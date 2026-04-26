package com.example.hotelbooking.service;

import com.example.hotelbooking.model.Booking;
import com.example.hotelbooking.repository.BookingRepository;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.concurrent.atomic.AtomicLong;

@Service
public class BookingService {
    private final BookingRepository bookingRepository;
    private final AtomicLong idGenerator = new AtomicLong(0);

    public BookingService(BookingRepository bookingRepository) {
        this.bookingRepository = bookingRepository;
    }

    public List<Booking> getAllBookings() {
        return bookingRepository.findAll();
    }

    public Booking getBooking(Long id) {
        return bookingRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Booking not found: " + id));
    }

    public Booking createBooking(Booking booking) {
        booking.setId(idGenerator.incrementAndGet());
        if (booking.getStatus() == null || booking.getStatus().isBlank()) {
            booking.setStatus("CONFIRMED");
        }
        return bookingRepository.save(booking);
    }

    public Booking updateBooking(Long id, Booking bookingRequest) {
        Booking current = getBooking(id);
        current.setGuestName(bookingRequest.getGuestName());
        current.setRoomType(bookingRequest.getRoomType());
        current.setCheckInDate(bookingRequest.getCheckInDate());
        current.setCheckOutDate(bookingRequest.getCheckOutDate());
        current.setStatus(bookingRequest.getStatus());
        return bookingRepository.save(current);
    }

    public void deleteBooking(Long id) {
        getBooking(id);
        bookingRepository.deleteById(id);
    }
}
