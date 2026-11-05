package com.splitbite.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import com.splitbite.entity.Participant;

public interface ParticipantRepository
        extends JpaRepository<Participant, Long> {

    List<Participant> findByBill_Id(Long billId);
    Optional<Participant> findByBill_IdAndTokenHash(Long billId, String tokenHash);
}
