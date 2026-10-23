package com.splitbite.repository;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import com.splitbite.entity.BillItem;

public interface BillItemRepository extends JpaRepository<BillItem, Long> {

    List<BillItem> findByBill_Id(Long billId);
}