package com.splitbite.entity;

import jakarta.persistence.*;

@Entity
public class Participant {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String name;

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

    public String getName() {
        return name;
    }

    public Long getBillId() {
        return bill.getId();
    }
}