package com.splitbite;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.ActiveProfiles;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

@ActiveProfiles("deploy")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:deployment-routing;DB_CLOSE_DELAY=-1",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.datasource.username=sa", "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=create-drop"
})
class WebDeploymentTests {
    @LocalServerPort int port;
    final HttpClient http = HttpClient.newHttpClient();

    HttpResponse<String> get(String path) throws Exception {
        return http.send(HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path)).GET().build(),
                HttpResponse.BodyHandlers.ofString());
    }

    @Test void copiedLinksAndRefreshesServeVueWithoutInterferingWithApiOrAssets() throws Exception {
        for (String path : List.of("/", "/create", "/join", "/join/ABC123", "/bill/ABC123",
                "/bill/ABC123/items", "/bill/ABC123/tax", "/bill/ABC123/claim",
                "/bill/ABC123/split", "/bill/ABC123/overview", "/demo", "/demo/overview")) {
            var response = get(path);
            assertEquals(200, response.statusCode(), path);
            assertTrue(response.body().contains("SplitBite deployment fixture"), path);
            assertTrue(response.headers().firstValue("content-type").orElse("").contains("text/html"));
        }
        assertEquals(200, get("/api/health").statusCode());
        assertEquals("export const deploymentFixture = true;", get("/assets/deployment-fixture.js").body().trim());
        assertEquals("OCR deployment fixture", get("/ocr/deployment-fixture.txt").body().trim());
        for (String path : List.of("/api/missing", "/assets/missing.js", "/ocr/missing.wasm.js", "/h2-console")) {
            var response = get(path);
            assertEquals(404, response.statusCode(), path);
            assertFalse(response.body().contains("SplitBite deployment fixture"), path);
        }
    }
}
