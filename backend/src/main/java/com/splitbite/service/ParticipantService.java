package com.splitbite.service;

import java.util.List;

import org.springframework.stereotype.Service;

import com.splitbite.entity.Bill;
import com.splitbite.entity.Participant;
import com.splitbite.repository.ParticipantRepository;

@Service
public class ParticipantService {

    private final ParticipantRepository participantRepository;
    private final BillService billService;

    public ParticipantService(
            ParticipantRepository participantRepository,
            BillService billService) {

        this.participantRepository = participantRepository;
        this.billService = billService;
    }

    public Participant joinBill(String shareCode, String name) {

        Bill bill = billService.getBillByShareCode(shareCode);

        Participant participant = new Participant(name.trim(), bill);

        return participantRepository.save(participant);
    }

    public List<Participant> getParticipants(String shareCode) {

        Bill bill = billService.getBillByShareCode(shareCode);

        return participantRepository.findByBill_Id(bill.getId());
    }
}