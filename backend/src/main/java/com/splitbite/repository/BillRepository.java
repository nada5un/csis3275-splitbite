package com.splitbite.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import com.splitbite.entity.Bill;

import java.util.Optional;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface BillRepository extends JpaRepository<Bill, Long> {

    Optional<Bill> findByShareCode(String shareCode);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select bill from Bill bill where bill.shareCode = :code")
    Optional<Bill> findForUpdateByShareCode(@Param("code") String code);
}
