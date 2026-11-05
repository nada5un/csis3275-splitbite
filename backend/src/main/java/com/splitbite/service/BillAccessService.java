package com.splitbite.service;

import com.splitbite.entity.Participant;
import com.splitbite.repository.ParticipantRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class BillAccessService {
    private final BillService bills;
    private final ParticipantRepository people;

    public BillAccessService(BillService bills, ParticipantRepository people) {
        this.bills = bills;
        this.people = people;
    }

    public boolean isHost(String code, String token) {
        return AccessTokens.matches(token, bills.getBillByShareCode(code).getHostTokenHash());
    }

    public void requireHost(String code, String token) {
        if (!isHost(code, token)) throw new ResponseStatusException(
                HttpStatus.FORBIDDEN, "Host access is required to edit this bill.");
    }

    public Participant currentParticipant(String code, String token) {
        var bill = bills.getBillByShareCode(code);
        String hash = AccessTokens.hash(token);
        if (hash == null) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Join this bill to choose items.");
        var participant = people.findByBill_IdAndTokenHash(bill.getId(), hash);
        if (participant.isPresent()) return participant.get();
        if (AccessTokens.matches(token, bill.getHostTokenHash()) && bill.getHostParticipantId() != null)
            return people.findById(bill.getHostParticipantId()).filter(p -> p.getBillId().equals(bill.getId()))
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN, "Host participant not found."));
        throw new ResponseStatusException(HttpStatus.FORBIDDEN, "This participant key does not belong to this bill.");
    }

    public Participant hostParticipant(String code, String token) {
        requireHost(code, token);
        var bill = bills.getBillByShareCode(code);
        if (bill.getHostParticipantId() == null) return null;
        return people.findById(bill.getHostParticipantId()).filter(p -> p.getBillId().equals(bill.getId())).orElse(null);
    }

    public void requireParticipant(String code, Long participantId, String token) {
        if (!currentParticipant(code, token).getId().equals(participantId))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You can only change your own selections.");
    }
}
