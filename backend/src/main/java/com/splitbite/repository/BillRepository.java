package com.splitbite.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import com.splitbite.entity.Bill;

import java.util.Optional;

public interface BillRepository extends JpaRepository<Bill, Long> {

    Optional<Bill> findByShareCode(String shareCode);
}