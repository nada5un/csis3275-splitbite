package com.splitbite.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import com.splitbite.entity.ItemClaim;

public interface ItemClaimRepository
        extends JpaRepository<ItemClaim, Long> {

    List<ItemClaim> findByItem_Id(Long itemId);
    void deleteAllByItem_Id(Long itemId);
    void deleteAllByParticipant_Id(Long participantId);

    Optional<ItemClaim> findByItem_IdAndParticipant_Id(
            Long itemId, Long participantId);
}
