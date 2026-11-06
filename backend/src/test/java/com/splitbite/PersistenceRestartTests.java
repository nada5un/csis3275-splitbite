package com.splitbite;

import com.splitbite.service.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.builder.SpringApplicationBuilder;
import java.math.BigDecimal;
import java.nio.file.Path;
import static org.junit.jupiter.api.Assertions.*;

class PersistenceRestartTests {
    @TempDir Path directory;
    @Test void billClaimsChargesAndPermissionHashesSurviveApplicationRestart() {
        String[] args = {"--spring.datasource.url=jdbc:h2:file:" + directory.resolve("persistent-bill"),
                "--spring.jpa.hibernate.ddl-auto=update", "--spring.h2.console.enabled=false", "--spring.jpa.open-in-view=false"};
        String host = AccessTokens.issue(), guest = AccessTokens.issue();
        String code; Long personId;
        try (var first = new SpringApplicationBuilder(BackendApplication.class).web(WebApplicationType.NONE).run(args)) {
            var bill = first.getBean(BillService.class).createBill("Restart dinner", AccessTokens.hash(host));
            code = bill.getShareCode();
            var person = first.getBean(ParticipantService.class).joinHost(code, "Sally", AccessTokens.hash(guest));
            personId = person.getId();
            var item = first.getBean(BillItemService.class).addItem(code, "Ramen", new BigDecimal("12.00"), 1, new BigDecimal("5"));
            first.getBean(ItemClaimService.class).claimItem(code, item.getId(), personId);
            first.getBean(BillService.class).updateTaxAndTip(code, new BigDecimal("0.60"), null, new BigDecimal("15"), "ITEMIZED", null);
        }
        try (var second = new SpringApplicationBuilder(BackendApplication.class).web(WebApplicationType.NONE).run(args)) {
            var bill = second.getBean(BillService.class).getBillByShareCode(code);
            assertEquals("Restart dinner", bill.getName());
            assertEquals(new BigDecimal("0.60"), bill.getTax());
            assertEquals(new BigDecimal("1.80"), bill.getTip());
            assertEquals("ITEMIZED", bill.getTaxMode());
            assertTrue(second.getBean(BillAccessService.class).isHost(code, host));
            assertEquals(personId, second.getBean(BillAccessService.class).hostParticipant(code, host).getId());
            assertEquals(personId, second.getBean(BillAccessService.class).currentParticipant(code, host).getId());
            assertEquals(personId, second.getBean(BillAccessService.class).currentParticipant(code, guest).getId());
            var items = second.getBean(BillItemService.class).getItems(code);
            assertEquals(1, items.size());
            assertEquals(0, items.get(0).getTaxRate().compareTo(new BigDecimal("5")));
            assertEquals(personId, second.getBean(ItemClaimService.class).getClaims(code, items.get(0).getId()).get(0).getParticipantId());
        }
    }
}
