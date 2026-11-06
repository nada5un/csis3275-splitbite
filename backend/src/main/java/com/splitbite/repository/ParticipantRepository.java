package com.splitbite.repository;

import java.util.List;
import java.util.Optional;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import org.springframework.data.jpa.repository.JpaRepository;
import com.splitbite.entity.Participant;

public interface ParticipantRepository
        extends JpaRepository<Participant, Long> {

    List<Participant> findByBill_Id(Long billId);
    Optional<Participant> findByBill_IdAndTokenHash(Long billId, String tokenHash);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select person from Participant person where person.id = :id")
    Optional<Participant> findForUpdate(@Param("id") Long id);
}
