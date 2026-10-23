package com.splitbite.entity;

import java.math.BigDecimal;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;

@Entity
public class Bill {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String name;
    private String shareCode;
    private BigDecimal tax = BigDecimal.ZERO;
    private BigDecimal tip = BigDecimal.ZERO;

    public Bill() {
    }

    public Bill(String name, String shareCode) {
        this.name = name;
        this.shareCode = shareCode;
    }

    public Long getId() {
        return id;
    }

    public String getName() {
        return name;
    }

    public String getShareCode() {
        return shareCode;
    }

    public BigDecimal getTax() {
        return tax;
    }

    public BigDecimal getTip() {
        return tip;
    }

    public void setName(String name) {
        this.name = name;
    }

    public void setShareCode(String shareCode) {
        this.shareCode = shareCode;
    }

    public void setTax(BigDecimal tax) {
        this.tax = tax;
    }

    public void setTip(BigDecimal tip) {
        this.tip = tip;
    }
}