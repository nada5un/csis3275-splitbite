package com.splitbite;

import com.splitbite.repository.BillRepository;
import com.splitbite.repository.ParticipantRepository;
import com.splitbite.service.AccessTokens;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class AccessApiTests {
    @LocalServerPort int port;
    @Autowired BillRepository bills;
    @Autowired ParticipantRepository people;
    @Autowired com.splitbite.service.ParticipantService participantService;
    @Autowired org.springframework.transaction.PlatformTransactionManager transactions;
    final HttpClient http = HttpClient.newHttpClient();
    final JsonMapper json = JsonMapper.builder().build();
    record Reply(int status, JsonNode body, String raw) {}

    Reply call(String method, String path, String body, String header, String token) throws Exception {
        var request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/api" + path));
        request.header("Content-Type", "application/json");
        if (token != null) request.header(header, token);
        request.method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(body));
        var response = http.send(request.build(), HttpResponse.BodyHandlers.ofString());
        return new Reply(response.statusCode(), response.body().isBlank() ? null : json.readTree(response.body()), response.body());
    }
    JsonNode create() throws Exception {
        var response = call("POST", "/bills", "{\"name\":\"Test dinner\"}", null, null);
        assertEquals(200, response.status());
        return response.body();
    }
    JsonNode join(String code, String name) throws Exception {
        var response = call("POST", "/bills/" + code + "/participants", "{\"name\":\"" + name + "\"}", null, null);
        assertEquals(200, response.status());
        return response.body();
    }
    JsonNode item(JsonNode bill, String price) throws Exception {
        var response = call("POST", "/bills/" + bill.get("shareCode").asString() + "/items",
                "{\"name\":\"Shared dish\",\"price\":" + price + ",\"quantity\":1}", "X-Host-Token", bill.get("hostToken").asString());
        assertEquals(200, response.status());
        return response.body();
    }

    @Test void onlyHostCanChangeItemsAndCharges() throws Exception {
        var bill = create(); var other = create();
        String base = "/bills/" + bill.get("shareCode").asString();
        var guest = join(bill.get("shareCode").asString(), "Tom");
        String data = "{\"name\":\"Tea\",\"price\":3,\"quantity\":1}";
        assertEquals(403, call("POST", base + "/items", data, null, null).status());
        assertEquals(403, call("POST", base + "/items", data, "X-Host-Token", guest.get("participantToken").asString()).status());
        assertEquals(403, call("POST", base + "/items", data, "X-Host-Token", other.get("hostToken").asString()).status());
        var dish = item(bill, "12.00");
        assertEquals(403, call("PUT", base + "/items/" + dish.get("id").asLong(), data, null, null).status());
        assertEquals(403, call("DELETE", base + "/items/" + dish.get("id").asLong(), null, null, null).status());
        String charges = "{\"tax\":0.60,\"tipPercent\":15}";
        assertEquals(403, call("PUT", base + "/charges", charges, null, null).status());
        assertEquals(200, call("PUT", base + "/charges", charges, "X-Host-Token", bill.get("hostToken").asString()).status());
        assertTrue(call("GET", base + "/access", null, "X-Host-Token", bill.get("hostToken").asString()).body().get("host").asBoolean());
        assertFalse(call("GET", base + "/access", null, null, null).body().get("host").asBoolean());
    }

    @Test void itemTaxesFollowTaxableProductsAndKeepEveryReceiptCent() throws Exception {
        var bill = create(); String code = bill.get("shareCode").asString();
        String base = "/bills/" + code, host = bill.get("hostToken").asString();
        var rates = List.of("0", "5", "12", "0", "0", "0", "5", "0", "5");
        var prices = List.of("17.34", "23.70", "9.99", "1.99", "12.99", "13.49", "14.79", "19.99", "17.99");
        var exempt = join(code, "Exempt"); var taxable = join(code, "Taxable");
        for (int i=0; i<prices.size(); i++) {
            var row = call("POST", base + "/items", "{\"name\":\"Product\",\"price\":" + prices.get(i)
                + ",\"quantity\":1,\"taxRate\":" + rates.get(i) + "}", "X-Host-Token", host);
            assertEquals(200, row.status());
            assertEquals(rates.get(i), row.body().get("taxRate").decimalValue().stripTrailingZeros().toPlainString());
            var person = rates.get(i).equals("0") ? exempt : taxable;
            assertEquals(200, call("POST", base + "/items/" + row.body().get("id").asLong() + "/claims",
                "{\"participantId\":" + person.get("id").asLong() + "}", "X-Participant-Token", person.get("participantToken").asString()).status());
        }
        assertEquals(200, call("PUT", base + "/charges", "{\"tax\":4.02,\"tip\":0,\"taxMode\":\"ITEMIZED\"}", "X-Host-Token", host).status());
        var summary = call("GET", base + "/summary", null, null, null).body();
        assertEquals("136.29", summary.get("grandTotal").decimalValue().toPlainString());
        assertEquals(0, summary.get("participants").get(0).get("tax").decimalValue().compareTo(java.math.BigDecimal.ZERO));
        assertEquals("4.02", summary.get("participants").get(1).get("tax").decimalValue().toPlainString());
        assertTrue(summary.get("fullyAssigned").asBoolean());
        assertFalse(summary.get("taxNeedsReview").asBoolean());
        // A newly added unreviewed product must not silently become exempt.
        item(bill, "1.00");
        var pending = call("GET", base + "/summary", null, null, null).body();
        assertTrue(pending.get("taxNeedsReview").asBoolean());
        assertEquals("4.02", pending.get("unallocatedTax").decimalValue().toPlainString());
    }

    @Test void itemTaxRateUpdatesAreHostOnlyValidatedAndAtomic() throws Exception {
        var bill=create(); var other=create();
        String base="/bills/"+bill.get("shareCode").asString(), host=bill.get("hostToken").asString();
        var row=item(bill,"10.00"); var foreign=item(other,"5.00");
        String valid="{\"tax\":0.50,\"tip\":0,\"taxMode\":\"ITEMIZED\",\"itemTaxRates\":{\""+row.get("id").asLong()+"\":5}}";
        assertEquals(403,call("PUT",base+"/charges",valid,null,null).status());
        assertEquals(200,call("PUT",base+"/charges",valid,"X-Host-Token",host).status());
        assertEquals(400,call("PUT",base+"/charges",valid.replace(":5}}",":101}}"),"X-Host-Token",host).status());
        assertEquals(400,call("PUT",base+"/charges",valid.replace("\""+row.get("id").asLong()+"\":5","\""+foreign.get("id").asLong()+"\":5"),"X-Host-Token",host).status());
        assertEquals(400,call("PUT",base+"/charges",valid.replace("\"tip\":0","\"tip\":-1").replace(":5}}",":12}}"),"X-Host-Token",host).status());
        var current=call("GET",base+"/items",null,null,null).body().get(0);
        assertEquals(0,current.get("taxRate").decimalValue().compareTo(new java.math.BigDecimal("5")));
        assertEquals("ITEMIZED",call("GET",base,null,null,null).body().get("taxMode").asString());
    }

    @Test void unclaimedAndSharedProductsKeepTheirOwnTax() throws Exception {
        var bill=create(); String code=bill.get("shareCode").asString();
        String base="/bills/"+code, host=bill.get("hostToken").asString();
        var row=item(bill,"10.00"); var missing=item(bill,"10.00");
        var a=join(code,"A"); var b=join(code,"B");
        for(var person:List.of(a,b)) assertEquals(200,call("POST",base+"/items/"+row.get("id").asLong()+"/claims",
            "{\"participantId\":"+person.get("id").asLong()+"}","X-Participant-Token",person.get("participantToken").asString()).status());
        String settings="{\"tax\":1.01,\"tip\":0,\"taxMode\":\"ITEMIZED\",\"itemTaxRates\":{\""+row.get("id").asLong()+"\":5,\""+missing.get("id").asLong()+"\":5}}";
        assertEquals(200,call("PUT",base+"/charges",settings,"X-Host-Token",host).status());
        var s=call("GET",base+"/summary",null,null,null).body();
        assertEquals("0.26",s.get("participants").get(0).get("tax").decimalValue().toPlainString());
        assertEquals("0.25",s.get("participants").get(1).get("tax").decimalValue().toPlainString());
        assertEquals(0,s.get("unallocatedTax").decimalValue().compareTo(new java.math.BigDecimal("0.50")));
        assertEquals(0,s.get("unallocatedTotal").decimalValue().compareTo(new java.math.BigDecimal("10.50")));
        assertEquals(200,call("PUT",base+"/items/"+row.get("id").asLong(),"{\"name\":\"Changed\",\"price\":11,\"quantity\":1,\"taxRate\":5}","X-Host-Token",host).status());
        assertTrue(call("GET",base+"/summary",null,null,null).body().get("taxNeedsReview").asBoolean());
        assertEquals(200,call("PUT",base+"/charges","{\"tax\":1.01,\"tip\":0}","X-Host-Token",host).status());
        assertTrue(call("GET",base+"/summary",null,null,null).body().get("taxNeedsReview").asBoolean());
        assertEquals(200,call("PUT",base+"/charges",settings,"X-Host-Token",host).status());
        assertFalse(call("GET",base+"/summary",null,null,null).body().get("taxNeedsReview").asBoolean());
    }

    @Test void participantCanOnlyClaimAndUnclaimTheirOwnFood() throws Exception {
        var bill = create(); String code = bill.get("shareCode").asString();
        var dish = item(bill, "10.01");
        var sally = join(code, "Sally"); var tom = join(code, "Tom");
        String path = "/bills/" + code + "/items/" + dish.get("id").asLong() + "/claims";
        String sallyBody = "{\"participantId\":" + sally.get("id").asLong() + "}";
        assertEquals(401, call("POST", path, sallyBody, null, null).status());
        assertEquals(403, call("POST", path, sallyBody, "X-Participant-Token", tom.get("participantToken").asString()).status());
        assertEquals(200, call("POST", path, sallyBody, "X-Participant-Token", sally.get("participantToken").asString()).status());
        assertEquals(403, call("DELETE", path + "/" + sally.get("id").asLong(), null, "X-Participant-Token", tom.get("participantToken").asString()).status());
        assertEquals(200, call("POST", path, "{\"participantId\":" + tom.get("id").asLong() + "}", "X-Participant-Token", tom.get("participantToken").asString()).status());
        assertEquals(2, call("GET", path, null, null, null).body().size());
        var split = call("GET", path.replace("/claims", "/claims/split"), null, null, null).body();
        assertEquals("10.01", split.get(0).get("amount").decimalValue().add(split.get(1).get("amount").decimalValue()).toPlainString());
        assertEquals(204, call("DELETE", path + "/" + sally.get("id").asLong(), null, "X-Participant-Token", sally.get("participantToken").asString()).status());
        assertEquals(tom.get("id").asLong(), call("GET", path, null, null, null).body().get(0).get("participantId").asLong());
    }

    @Test void tokensAreHashedAndNeverLeakedInPublicReads() throws Exception {
        var bill = create(); String code = bill.get("shareCode").asString();
        var guest = join(code, "Sally"); String token = guest.get("participantToken").asString();
        assertEquals(43, token.length());
        assertNotEquals(token, bill.get("hostToken").asString());
        assertEquals(AccessTokens.hash(token), people.findById(guest.get("id").asLong()).orElseThrow().getTokenHash());
        assertEquals(AccessTokens.hash(bill.get("hostToken").asString()), bills.findByShareCode(code).orElseThrow().getHostTokenHash());
        for (String path : List.of("", "/participants", "/summary")) {
            String body = call("GET", "/bills/" + code + path, null, null, null).raw();
            assertFalse(body.contains("Token")); assertFalse(body.contains(token));
            assertFalse(body.contains(bill.get("hostToken").asString()));
        }
        var me = call("GET", "/bills/" + code + "/participants/me", null, "X-Participant-Token", token);
        assertEquals(200, me.status()); assertEquals(guest.get("id").asLong(), me.body().get("id").asLong());
        String otherCode = create().get("shareCode").asString();
        assertEquals(403, call("GET", "/bills/" + otherCode + "/participants/me", null, "X-Participant-Token", token).status());
    }

    @Test void hostDeletesClaimedItemInOneTransactionAndGuestsCannotDeleteIt() throws Exception {
        var bill = create(); String code = bill.get("shareCode").asString(); var dish = item(bill, "12.00");
        var guest = join(code, "Sally"); String path = "/bills/" + code + "/items/" + dish.get("id").asLong();
        assertEquals(200, call("POST", path + "/claims", "{\"participantId\":" + guest.get("id").asLong() + "}", "X-Participant-Token", guest.get("participantToken").asString()).status());
        assertEquals(403, call("DELETE", path, null, "X-Host-Token", guest.get("participantToken").asString()).status());
        assertEquals(1, call("GET", path + "/claims", null, null, null).body().size());
        assertEquals(204, call("DELETE", path, null, "X-Host-Token", bill.get("hostToken").asString()).status());
        assertEquals(0, call("GET", "/bills/" + code + "/items", null, null, null).body().size());
        assertEquals(200, call("GET", "/bills/" + code + "/summary", null, null, null).status());
    }

    @Test void simultaneousDuplicateClaimsAreRejectedWithoutDuplicates() throws Exception {
        var bill = create(); String code = bill.get("shareCode").asString(); var dish = item(bill, "12.00"); var guest = join(code, "Sally");
        String path = "/bills/" + code + "/items/" + dish.get("id").asLong() + "/claims";
        var request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/api" + path))
                .header("Content-Type", "application/json").header("X-Participant-Token", guest.get("participantToken").asString())
                .POST(HttpRequest.BodyPublishers.ofString("{\"participantId\":" + guest.get("id").asLong() + "}")).build();
        var first = http.sendAsync(request, HttpResponse.BodyHandlers.ofString());
        var second = http.sendAsync(request, HttpResponse.BodyHandlers.ofString());
        CompletableFuture.allOf(first, second).join();
        assertEquals(List.of(200, 400), List.of(first.join().statusCode(), second.join().statusCode()).stream().sorted().toList());
        assertEquals(1, call("GET", path, null, null, null).body().size());
    }

    @Test void invalidItemPrecisionDoesNotCreateRows() throws Exception {
        var bill = create(); String path = "/bills/" + bill.get("shareCode").asString() + "/items";
        assertEquals(400, call("POST", path, "{\"name\":\"Tea\",\"price\":1.001,\"quantity\":1}", "X-Host-Token", bill.get("hostToken").asString()).status());
        assertEquals(0, call("GET", path, null, null, null).body().size());
    }

    @Test void hostLinkRestoresTheSameParticipantAndSelectionsWithoutCreatingDuplicates() throws Exception {
        var bill = create(); String code = bill.get("shareCode").asString(), host = bill.get("hostToken").asString();
        String base = "/bills/" + code;
        var owner = call("POST", base + "/participants", "{\"name\":\"Sally\"}", "X-Host-Token", host).body();
        var dish = item(bill, "12.00"); var guest = join(code, "Tom");
        String claims = base + "/items/" + dish.get("id").asLong() + "/claims";
        assertEquals(200, call("POST", claims, "{\"participantId\":" + owner.get("id").asLong() + "}", "X-Participant-Token", owner.get("participantToken").asString()).status());
        var restored = call("GET", base + "/access", null, "X-Host-Token", host).body().get("participant");
        assertEquals(owner.get("id").asLong(), restored.get("id").asLong());
        assertEquals("Sally", restored.get("name").asString());
        assertEquals(owner.get("id").asLong(), call("GET", base + "/participants/me", null, "X-Participant-Token", host).body().get("id").asLong());
        var again = call("POST", base + "/participants", "{\"name\":\"Sally\"}", "X-Host-Token", host);
        assertEquals(200, again.status()); assertEquals(owner.get("id").asLong(), again.body().get("id").asLong());
        assertEquals(2, call("GET", base + "/participants", null, null, null).body().size());
        assertFalse(call("GET", base + "/access", null, null, null).body().has("participant"));
        assertEquals(403, call("POST", claims, "{\"participantId\":" + guest.get("id").asLong() + "}", "X-Participant-Token", host).status());
        assertEquals(204, call("DELETE", claims + "/" + owner.get("id").asLong(), null, "X-Participant-Token", host).status());
    }

    @Test void onlyTheCorrectHostCanRemoveGuestsAndTheHostCannotBeRemoved() throws Exception {
        var bill = create(); var other = create();
        String code = bill.get("shareCode").asString(), base = "/bills/" + code;
        String host = bill.get("hostToken").asString();
        var owner = call("POST", base + "/participants", "{\"name\":\"Host\"}", "X-Host-Token", host).body();
        var guest = join(code, "Tom"); var outsider = join(other.get("shareCode").asString(), "Alex");
        String target = base + "/participants/" + guest.get("id").asLong();
        for (String key : List.of("invalid", guest.get("participantToken").asString(), other.get("hostToken").asString()))
            assertEquals(403, call("DELETE", target, null, "X-Host-Token", key).status());
        assertEquals(403, call("DELETE", target, null, null, null).status());
        assertEquals(409, call("DELETE", base + "/participants/" + owner.get("id").asLong(), null, "X-Host-Token", host).status());
        assertEquals(404, call("DELETE", base + "/participants/" + outsider.get("id").asLong(), null, "X-Host-Token", host).status());
        assertEquals(2, call("GET", base + "/participants", null, null, null).body().size());
        assertEquals(204, call("DELETE", target, null, "X-Host-Token", host).status());
        assertEquals(404, call("DELETE", target, null, "X-Host-Token", host).status());
        assertEquals(1, call("GET", base + "/participants", null, null, null).body().size());
    }

    @Test void removalReleasesClaimsRecalculatesSharedFoodAndRevokesTheOldKey() throws Exception {
        var bill = create(); String code = bill.get("shareCode").asString(), base = "/bills/" + code;
        var shared = item(bill, "10.01"); var sole = item(bill, "5.00");
        var sally = join(code, "Sally"); var tom = join(code, "Tom");
        for (var person : List.of(sally, tom)) assertEquals(200, call("POST", base + "/items/" + shared.get("id").asLong() + "/claims",
                "{\"participantId\":" + person.get("id").asLong() + "}", "X-Participant-Token", person.get("participantToken").asString()).status());
        String soleClaims = base + "/items/" + sole.get("id").asLong() + "/claims";
        assertEquals(200, call("POST", soleClaims, "{\"participantId\":" + tom.get("id").asLong() + "}", "X-Participant-Token", tom.get("participantToken").asString()).status());
        assertEquals(200, call("PUT", base + "/charges", "{\"tax\":1.23,\"tipPercent\":18}", "X-Host-Token", bill.get("hostToken").asString()).status());
        var before = call("GET", base + "/summary", null, null, null).body();
        assertEquals(204, call("DELETE", base + "/participants/" + tom.get("id").asLong(), null, "X-Host-Token", bill.get("hostToken").asString()).status());
        var after = call("GET", base + "/summary", null, null, null).body();
        assertEquals(1, after.get("participants").size());
        assertEquals(sally.get("id").asLong(), after.get("participants").get(0).get("participantId").asLong());
        assertEquals("10.01", after.get("participants").get(0).get("subtotal").decimalValue().toPlainString());
        assertEquals(0, new java.math.BigDecimal("5.00").compareTo(after.get("unclaimedSubtotal").decimalValue()));
        for (String key : List.of("subtotal", "tax", "tip", "grandTotal")) assertEquals(before.get(key), after.get(key));
        assertEquals(0, after.get("grandTotal").decimalValue().compareTo(after.get("participants").get(0).get("total").decimalValue().add(after.get("unallocatedTotal").decimalValue())));
        assertEquals(2, call("GET", base + "/items", null, null, null).body().size());
        assertEquals(0, call("GET", soleClaims, null, null, null).body().size());
        assertEquals(403, call("GET", base + "/participants/me", null, "X-Participant-Token", tom.get("participantToken").asString()).status());
        assertEquals(403, call("POST", soleClaims, "{\"participantId\":" + tom.get("id").asLong() + "}", "X-Participant-Token", tom.get("participantToken").asString()).status());
        assertNotEquals(tom.get("id").asLong(), join(code, "Tom").get("id").asLong());
    }

    @Test void removalRollsBackBothThePersonAndTheirClaimsTogether() throws Exception {
        var bill = create(); String code = bill.get("shareCode").asString(), base = "/bills/" + code;
        var dish = item(bill, "12.00"); var guest = join(code, "Tom");
        String claims = base + "/items/" + dish.get("id").asLong() + "/claims";
        assertEquals(200, call("POST", claims, "{\"participantId\":" + guest.get("id").asLong() + "}", "X-Participant-Token", guest.get("participantToken").asString()).status());
        assertThrows(IllegalStateException.class, () -> new org.springframework.transaction.support.TransactionTemplate(transactions).execute(status -> {
            participantService.removeParticipant(code, guest.get("id").asLong());
            throw new IllegalStateException("Simulated failure before commit");
        }));
        assertTrue(people.existsById(guest.get("id").asLong()));
        assertEquals(1, call("GET", claims, null, null, null).body().size());
    }

    @Test void simultaneousClaimAndRemovalCannotLeaveOrphanSelections() throws Exception {
        for (int attempt = 0; attempt < 6; attempt++) {
            var bill = create(); String code = bill.get("shareCode").asString(), base = "/bills/" + code;
            var dish = item(bill, "12.00"); var guest = join(code, "Tom");
            String claims = base + "/items/" + dish.get("id").asLong() + "/claims";
            var claimRequest = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/api" + claims))
                    .header("Content-Type", "application/json").header("X-Participant-Token", guest.get("participantToken").asString())
                    .POST(HttpRequest.BodyPublishers.ofString("{\"participantId\":" + guest.get("id").asLong() + "}")).build();
            var removeRequest = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/api" + base + "/participants/" + guest.get("id").asLong()))
                    .header("X-Host-Token", bill.get("hostToken").asString()).DELETE().build();
            var claim = http.sendAsync(claimRequest, HttpResponse.BodyHandlers.ofString());
            var remove = http.sendAsync(removeRequest, HttpResponse.BodyHandlers.ofString());
            CompletableFuture.allOf(claim, remove).join();
            assertEquals(204, remove.join().statusCode(), remove.join().body());
            assertTrue(List.of(200, 403, 404).contains(claim.join().statusCode()), claim.join().body());
            assertEquals(0, call("GET", claims, null, null, null).body().size());
            assertEquals(0, call("GET", base + "/participants", null, null, null).body().size());
            assertEquals(200, call("GET", base + "/summary", null, null, null).status());
        }
    }

    @Test void olderHostParticipantCanOnlyBeLinkedUsingBothPrivateKeys() throws Exception {
        var bill = create(); String code = bill.get("shareCode").asString(), host = bill.get("hostToken").asString();
        var owner = join(code, "Sally"); var other = join(code, "Tom");
        String path = "/bills/" + code + "/host-participant";
        String body = "{\"participantId\":" + owner.get("id").asLong() + "}";
        assertEquals(401, call("POST", path, body, "X-Host-Token", host).status());
        var request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/api" + path))
                .header("Content-Type", "application/json").header("X-Host-Token", host)
                .header("X-Participant-Token", owner.get("participantToken").asString())
                .POST(HttpRequest.BodyPublishers.ofString(body)).build();
        assertEquals(200, http.send(request, HttpResponse.BodyHandlers.ofString()).statusCode());
        assertEquals(owner.get("id").asLong(), call("GET", "/bills/" + code + "/participants/me", null, "X-Participant-Token", host).body().get("id").asLong());
        assertEquals(200, call("GET", "/bills/" + code + "/participants/me", null, "X-Participant-Token", owner.get("participantToken").asString()).status());
        var takeover = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/api" + path))
                .header("Content-Type", "application/json").header("X-Host-Token", host)
                .header("X-Participant-Token", other.get("participantToken").asString())
                .POST(HttpRequest.BodyPublishers.ofString("{\"participantId\":" + other.get("id").asLong() + "}")).build();
        assertEquals(409, http.send(takeover, HttpResponse.BodyHandlers.ofString()).statusCode());
    }
}
