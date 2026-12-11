<?php

namespace App\Support;

use App\Models\Appointment;
use App\Models\Booking;
use App\Models\User;
use Illuminate\Support\Facades\URL;

/**
 * Links in emails point at the Next.js frontend, which then calls the API.
 */
class FrontendLinks
{
    public static function base(): string
    {
        return rtrim((string) config('app.frontend_url'), '/');
    }

    public static function verifyEmail(User $user): string
    {
        $signedPath = URL::temporarySignedRoute(
            'v1.auth.verification.verify',
            now()->addMinutes(self::verificationMinutes()),
            ['id' => $user->getKey(), 'hash' => sha1($user->getEmailForVerification())],
            absolute: false,
        );

        return self::base().'/verify-email?'.http_build_query(['link' => $signedPath]);
    }

    public static function resetPassword(User $user, string $token): string
    {
        return self::base().'/reset-password?'.http_build_query(['token' => $token, 'email' => $user->getEmailForPasswordReset()]);
    }

    /**
     * The link on a location's self check-in poster.
     */
    public static function selfCheckIn(string $token): string
    {
        return self::base().'/check-in/'.$token;
    }

    public static function order(string $reference): string
    {
        return self::base().'/dashboard/orders/'.$reference;
    }

    public static function adminOrder(string $reference): string
    {
        return self::base().'/admin/orders/'.$reference;
    }

    /**
     * The booking page. Carries the booking's private token so guests (and anyone signed out)
     * can open it straight from an email.
     */
    public static function booking(Booking $booking): string
    {
        return self::base().'/bookings/'.$booking->reference.'?'.http_build_query(['token' => $booking->manage_token]);
    }

    /**
     * Where gateways send someone back after paying for a booking.
     */
    public static function bookingPaymentReturn(Booking $booking, string $paymentReference): string
    {
        return self::base().'/bookings/'.$booking->reference.'/return/'.$paymentReference.'?'.http_build_query(['token' => $booking->manage_token]);
    }

    /**
     * Booking page for one space, optionally opened on a date.
     */
    public static function bookSpace(string $slug, ?string $date = null): string
    {
        return self::base().'/book/'.$slug.($date ? '?'.http_build_query(['date' => $date]) : '');
    }

    public static function adminBooking(string $reference): string
    {
        return self::base().'/admin/bookings/'.$reference;
    }

    public static function agreement(int $documentId): string
    {
        return self::base().'/dashboard/agreements/'.$documentId;
    }

    public static function workspacePlans(): string
    {
        return self::base().'/dashboard/workspace';
    }

    public static function mailbox(): string
    {
        return self::base().'/dashboard/mailbox';
    }

    /**
     * The public page that confirms a proof-of-address letter is genuine.
     */
    public static function addressVerification(string $code): string
    {
        return self::base().'/verify/address/'.$code;
    }

    public static function adminMail(): string
    {
        return self::base().'/admin/mail';
    }

    public static function compliance(?int $businessId = null): string
    {
        return self::base().'/dashboard/businesses'.($businessId ? '/'.$businessId : '');
    }

    public static function consultation(string $reference): string
    {
        return self::base().'/dashboard/consultations/'.$reference;
    }

    public static function consultations(): string
    {
        return self::base().'/dashboard/consultations';
    }

    public static function adminConsultation(string $reference): string
    {
        return self::base().'/admin/consultations/'.$reference;
    }

    /**
     * The client's private page for an appointment staff booked: confirm or ask to reschedule.
     * The token lets clients without an account open it straight from a message.
     */
    public static function appointment(Appointment $appointment): string
    {
        return self::base().'/appointments/'.$appointment->reference.'?'.http_build_query(['token' => $appointment->response_token]);
    }

    public static function adminAppointment(string $reference): string
    {
        return self::base().'/admin/appointments/'.$reference;
    }

    public static function adminLibrary(): string
    {
        return self::base().'/admin/library?tab=requests';
    }

    public static function adminFormResponse(int $formId, int $submissionId): string
    {
        return self::base()."/admin/forms/{$formId}/responses/{$submissionId}";
    }

    public static function referrals(): string
    {
        return self::base().'/dashboard/refer';
    }

    public static function signUpWithReferral(string $code): string
    {
        return self::base().'/register?'.http_build_query(['ref' => $code]);
    }

    public static function waitlist(): string
    {
        return self::base().'/dashboard/workspace/waitlist';
    }

    /**
     * The visitor pass a member shares with their guest.
     */
    public static function visitorPass(string $token): string
    {
        return self::base().'/visit/'.$token;
    }

    public static function visitors(): string
    {
        return self::base().'/dashboard/visitors';
    }

    public static function review(string $kind, string $reference): string
    {
        return self::base().'/dashboard/review?'.http_build_query([$kind => $reference]);
    }

    public static function teamInvite(string $token): string
    {
        return self::base().'/team-invite/'.$token;
    }

    public static function register(string $email): string
    {
        return self::base().'/register?'.http_build_query(['email' => $email]);
    }

    /**
     * The bookings table filtered to requests to approve and transfers to check.
     */
    public static function adminBookingsNeedingAction(): string
    {
        return self::base().'/admin/bookings?filter=action';
    }

    public static function adminTransfers(): string
    {
        return self::base().'/admin/finance/transfers';
    }

    public static function invoice(int $invoiceId): string
    {
        return self::base().'/dashboard/billing/invoices/'.$invoiceId;
    }

    public static function receipt(string $paymentReference): string
    {
        return self::base().'/dashboard/billing/receipts/'.$paymentReference;
    }

    /**
     * Where gateways send the customer back after paying (or cancelling).
     */
    public static function paymentReturn(string $paymentReference): string
    {
        return self::base().'/dashboard/billing/return/'.$paymentReference;
    }

    public static function login(): string
    {
        return self::base().'/login';
    }

    public static function verificationMinutes(): int
    {
        return (int) config('auth.verification.expire', 60);
    }

    public static function resetMinutes(): int
    {
        return (int) config('auth.passwords.users.expire', 60);
    }
}
