package com.splitbite.controller;

import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/** Serve Vue Router entry points when the frontend is bundled into the server. */
@Controller
@Profile("deploy")
public class FrontendController {
    // Explicit routes keep missing API calls, scripts and OCR assets as 404s.
    @GetMapping({
            "/", "/create", "/join", "/join/{shareCode}",
            "/bill/{shareCode}",
            "/bill/{shareCode}/{section:items|tax|claim|split|overview}",
            "/demo", "/demo/{section:items|tax|claim|split|overview}"
    })
    public String frontend() {
        return "forward:/index.html";
    }
}
