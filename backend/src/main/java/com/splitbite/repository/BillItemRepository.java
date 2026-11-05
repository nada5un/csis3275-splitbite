package com.splitbite.repository;

import java.util.List;
import java.util.Optional;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import org.springframework.data.jpa.repository.JpaRepository;
import com.splitbite.entity.BillItem;

public interface BillItemRepository extends JpaRepository<BillItem, Long> {

    List<BillItem> findByBill_Id(Long billId);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select item from BillItem item where item.id = :id")
    Optional<BillItem> findForUpdate(@Param("id") Long id);
}
