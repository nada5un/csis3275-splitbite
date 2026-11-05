package com.splitbite.entity;

import jakarta.persistence.*;
import com.fasterxml.jackson.annotation.JsonIgnore;

@Entity
public class Participant {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String name;

    @JsonIgnore
    @Column(length = 64)
    private String tokenHash;

    @ManyToOne
    @JoinColumn(name = "bill_id", nullable = false)
    private Bill bill;

    public Participant() {
    }

    public Participant(String name, Bill bill) {
        this.name = name;
        this.bill = bill;
    }

    public Long getId() {
        return id;
    }

    @JsonIgnore
    public String getTokenHash() { return tokenHash; }
    public void setTokenHash(String value) { tokenHash = value; }

    public String getName() {
        return name;
    }

    public Long getBillId() {
        return bill.getId();
    }
}
