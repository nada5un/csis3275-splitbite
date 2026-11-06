package com.splitbite.service;

import java.util.List;

import org.springframework.stereotype.Service;

import com.splitbite.entity.Bill;
import com.splitbite.entity.Participant;
import com.splitbite.repository.ParticipantRepository;
import com.splitbite.repository.BillRepository;
import com.splitbite.repository.ItemClaimRepository;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

@Service
public class ParticipantService {

    private final ParticipantRepository participantRepository;
    private final BillService billService;
    private final BillRepository bills;
    private final ItemClaimRepository claims;

    public ParticipantService(
            ParticipantRepository participantRepository,
            BillService billService, BillRepository bills, ItemClaimRepository claims) {

        this.participantRepository = participantRepository;
        this.billService = billService;
        this.bills = bills;
        this.claims = claims;
    }

    public Participant joinBill(String shareCode, String name, String tokenHash) {

        Bill bill = billService.getBillByShareCode(shareCode);

        Participant participant = new Participant(name.trim(), bill);
        participant.setTokenHash(tokenHash);

        return participantRepository.save(participant);
    }

    public List<Participant> getParticipants(String shareCode) {

        Bill bill = billService.getBillByShareCode(shareCode);

        return participantRepository.findByBill_Id(bill.getId());
    }

    @Transactional
    public Participant joinHost(String code, String name, String tokenHash) {
        Bill bill = bills.findForUpdateByShareCode(code).orElseThrow(java.util.NoSuchElementException::new);
        if (bill.getHostParticipantId() != null) {
            Participant existing = participantRepository.findById(bill.getHostParticipantId()).orElseThrow(java.util.NoSuchElementException::new);
            if (!existing.getName().equals(name.trim())) throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "This host link already belongs to a participant. Reopen the bill to restore that person.");
            return existing;
        }
        Participant person = new Participant(name.trim(), bill);
        person.setTokenHash(tokenHash);
        participantRepository.saveAndFlush(person);
        bill.setHostParticipantId(person.getId());
        bills.save(bill);
        return person;
    }

    // Migration requires both the host key and that participant's private key at
    // the controller. Never infer a host identity from a public name or position.
    @Transactional
    public Participant linkHost(String code, Long participantId) {
        Bill bill = bills.findForUpdateByShareCode(code).orElseThrow(java.util.NoSuchElementException::new);
        Participant person = participantRepository.findById(participantId).orElseThrow(java.util.NoSuchElementException::new);
        if (!person.getBillId().equals(bill.getId())) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        if (bill.getHostParticipantId() != null && !bill.getHostParticipantId().equals(person.getId()))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "The host already has a participant profile.");
        bill.setHostParticipantId(person.getId());
        bills.save(bill);
        return person;
    }

    @Transactional
    public void removeParticipant(String code, Long participantId) {
        Bill bill = bills.findForUpdateByShareCode(code).orElseThrow(java.util.NoSuchElementException::new);
        Participant person = participantRepository.findForUpdate(participantId).orElseThrow(java.util.NoSuchElementException::new);
        if (!person.getBillId().equals(bill.getId())) throw new java.util.NoSuchElementException("Participant not found in this bill");
        if (person.getId().equals(bill.getHostParticipantId()))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "The host cannot be removed from their own bill.");
        // Lock the participant before releasing claims. Claim writes take the
        // same lock, so no new selection can race into this removal transaction.
        claims.deleteAllByParticipant_Id(person.getId());
        claims.flush();
        participantRepository.delete(person);
        participantRepository.flush();
    }
}
