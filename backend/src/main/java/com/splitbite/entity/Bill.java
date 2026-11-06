package com.splitbite.entity;

import java.math.BigDecimal;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Column;
import com.fasterxml.jackson.annotation.JsonIgnore;

@Entity
public class Bill {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String name;
    @Column(nullable = false, unique = true, length = 6)
    private String shareCode;
    @JsonIgnore
    @Column(length = 64)
    private String hostTokenHash;
    @JsonIgnore
    private Long hostParticipantId;
    private BigDecimal tax = BigDecimal.ZERO;
    private String taxMode;
    private Boolean taxReviewRequired;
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

    @JsonIgnore
    public String getHostTokenHash() { return hostTokenHash; }
    public void setHostTokenHash(String value) { hostTokenHash = value; }
    @JsonIgnore
    public Long getHostParticipantId() { return hostParticipantId; }
    public void setHostParticipantId(Long value) { hostParticipantId = value; }

    public String getName() {
        return name;
    }

    public String getShareCode() {
        return shareCode;
    }

    public BigDecimal getTax() {
        return tax;
    }
    public String getTaxMode() { return taxMode == null ? "PROPORTIONAL" : taxMode; }
    public void setTaxMode(String value) { taxMode = value; }
    public boolean isTaxReviewRequired() { return Boolean.TRUE.equals(taxReviewRequired); }
    public void setTaxReviewRequired(boolean value) { taxReviewRequired = value; }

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
