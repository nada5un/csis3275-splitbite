package com.splitbite.entity;

import jakarta.persistence.*;

@Entity
@Table(
    uniqueConstraints = @UniqueConstraint(
        columnNames = {"bill_item_id", "participant_id"}
    )
)
public class ItemClaim {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne
    @JoinColumn(name = "bill_item_id", nullable = false)
    private BillItem item;

    @ManyToOne
    @JoinColumn(name = "participant_id", nullable = false)
    private Participant participant;

    public ItemClaim() {
    }

    public ItemClaim(BillItem item, Participant participant) {
        this.item = item;
        this.participant = participant;
    }

    public Long getId() {
        return id;
    }

    public Long getItemId() {
        return item.getId();
    }

    public Long getParticipantId() {
        return participant.getId();
    }

    public String getParticipantName() {
        return participant.getName();
    }
}