<?php

namespace App\Enums;

/**
 * System emails whose wording admins can edit. Each case carries its default copy and
 * the placeholders it supports, and a group for the editor's list.
 */
enum EmailTemplateKey: string
{
    case EmailVerification = 'email_verification';
    case PasswordReset = 'password_reset';
    case StaffInvite = 'staff_invite';
    case PasswordChanged = 'password_changed';
    case CustomerImported = 'customer_imported';
    case CustomerAdded = 'customer_added';
    case CustomerMessage = 'customer_message';
    case TeamInvite = 'team_invite';
    case ReferralWelcome = 'referral_welcome';
    case ReferralReward = 'referral_reward';
    case InvoiceIssued = 'invoice_issued';
    case PaymentReceipt = 'payment_receipt';
    case TransferReceived = 'transfer_received';
    case TransferRejected = 'transfer_rejected';
    case InvoiceReminder = 'invoice_reminder';
    case CheckoutNudge = 'checkout_nudge';
    case OrderReceived = 'order_received';
    case OrderUpdated = 'order_updated';
    case InfoRequested = 'info_requested';
    case OrderCompleted = 'order_completed';
    case OrderMessage = 'order_message';
    case BookingConfirmed = 'booking_confirmed';
    case BookingAwaitingPayment = 'booking_awaiting_payment';
    case BookingPendingApproval = 'booking_pending_approval';
    case BookingReminder = 'booking_reminder';
    case BookingEndingSoon = 'booking_ending_soon';
    case BookingEnded = 'booking_ended';
    case BookingCancelled = 'booking_cancelled';
    case WaitlistSpotOpen = 'waitlist_spot_open';
    case GuestAccountInvite = 'guest_account_invite';
    case PassActivated = 'pass_activated';
    case PassExpiring = 'pass_expiring';
    case MembershipActivated = 'membership_activated';
    case MembershipRenewalDue = 'membership_renewal_due';
    case PassRenewalDue = 'pass_renewal_due';
    case RenewalUpcoming = 'renewal_upcoming';
    case RenewalFailed = 'renewal_failed';
    case MailReceived = 'mail_received';
    case MailScanned = 'mail_scanned';
    case ComplianceDueSoon = 'compliance_due_soon';
    case ComplianceOverdue = 'compliance_overdue';
    case ConsultationConfirmed = 'consultation_confirmed';
    case ConsultationReminder = 'consultation_reminder';
    case ConsultationCancelled = 'consultation_cancelled';
    case AppointmentScheduled = 'appointment_scheduled';
    case AppointmentReminder = 'appointment_reminder';
    case AppointmentStartingSoon = 'appointment_starting_soon';
    case AppointmentChanged = 'appointment_changed';
    case AppointmentCancelled = 'appointment_cancelled';
    case DocumentToSign = 'document_to_sign';
    case ScholarshipSubmitted = 'scholarship_submitted';
    case ScholarshipStatusChanged = 'scholarship_status_changed';
    case ScholarshipDraftReminder = 'scholarship_draft_reminder';
    case StaffOrderAssigned = 'staff_order_assigned';
    case StaffTransferToReview = 'staff_transfer_to_review';
    case StaffNewBooking = 'staff_new_booking';
    case StaffBookingRequest = 'staff_booking_request';
    case StaffMailRequest = 'staff_mail_request';
    case StaffBookRequest = 'staff_book_request';
    case StaffNewConsultation = 'staff_new_consultation';
    case StaffAppointmentReschedule = 'staff_appointment_reschedule';

    /**
     * Groups in the order the editor lists them.
     */
    public const GROUPS = ['Account', 'Billing', 'Orders', 'Bookings', 'Passes and memberships', 'Virtual office', 'Compliance', 'Consultations', 'Appointments', 'Documents', 'Scholarships', 'Staff alerts'];

    public function group(): string
    {
        return match ($this) {
            self::EmailVerification, self::PasswordReset, self::StaffInvite, self::PasswordChanged, self::CustomerImported, self::CustomerAdded, self::CustomerMessage, self::TeamInvite, self::ReferralWelcome, self::ReferralReward => 'Account',
            self::InvoiceIssued, self::PaymentReceipt, self::TransferReceived, self::TransferRejected, self::InvoiceReminder, self::CheckoutNudge => 'Billing',
            self::OrderReceived, self::OrderUpdated, self::InfoRequested, self::OrderCompleted, self::OrderMessage => 'Orders',
            self::BookingConfirmed, self::BookingAwaitingPayment, self::BookingPendingApproval, self::BookingReminder, self::BookingEndingSoon, self::BookingEnded,
            self::BookingCancelled, self::GuestAccountInvite, self::WaitlistSpotOpen => 'Bookings',
            self::PassActivated, self::PassExpiring, self::MembershipActivated, self::MembershipRenewalDue,
            self::PassRenewalDue, self::RenewalUpcoming, self::RenewalFailed => 'Passes and memberships',
            self::MailReceived, self::MailScanned => 'Virtual office',
            self::ComplianceDueSoon, self::ComplianceOverdue => 'Compliance',
            self::ConsultationConfirmed, self::ConsultationReminder, self::ConsultationCancelled => 'Consultations',
            self::AppointmentScheduled, self::AppointmentReminder, self::AppointmentStartingSoon, self::AppointmentChanged, self::AppointmentCancelled => 'Appointments',
            self::StaffOrderAssigned, self::StaffTransferToReview, self::StaffNewBooking, self::StaffBookingRequest, self::StaffMailRequest, self::StaffBookRequest, self::StaffNewConsultation,
            self::StaffAppointmentReschedule => 'Staff alerts',
            self::DocumentToSign => 'Documents',
            self::ScholarshipSubmitted, self::ScholarshipStatusChanged, self::ScholarshipDraftReminder => 'Scholarships',
        };
    }

    /**
     * Whether the event also appears under the bell in the app.
     * Sign-in links (verify, reset, invites) only make sense in an inbox.
     */
    public function showsInApp(): bool
    {
        return ! in_array($this, [self::EmailVerification, self::PasswordReset, self::StaffInvite, self::CustomerImported, self::CustomerAdded, self::GuestAccountInvite, self::TeamInvite], true);
    }

    public function name(): string
    {
        return match ($this) {
            self::EmailVerification => 'Verify email',
            self::PasswordReset => 'Password reset',
            self::StaffInvite => 'Staff invitation',
            self::PasswordChanged => 'Password changed',
            self::CustomerImported => 'Imported customer: sign-in details',
            self::CustomerAdded => 'Customer added by staff: set a password',
            self::CustomerMessage => 'Message from the team',
            self::TeamInvite => 'Invitation to a customer team',
            self::ReferralWelcome => 'Referred friend: welcome discount',
            self::ReferralReward => 'Referral reward earned',
            self::WaitlistSpotOpen => 'Waitlist: a spot opened up',
            self::InvoiceIssued => 'New invoice',
            self::PaymentReceipt => 'Payment receipt',
            self::TransferReceived => 'Transfer received',
            self::TransferRejected => 'Transfer not confirmed',
            self::InvoiceReminder => 'Payment reminder',
            self::CheckoutNudge => 'Finish your booking',
            self::OrderReceived => 'Order received',
            self::OrderUpdated => 'Order progress update',
            self::InfoRequested => 'Information needed',
            self::OrderCompleted => 'Order completed',
            self::OrderMessage => 'New message on an order',
            self::BookingConfirmed => 'Booking confirmed',
            self::BookingAwaitingPayment => 'Booking held, payment needed',
            self::BookingPendingApproval => 'Booking request received',
            self::BookingReminder => 'Booking reminder',
            self::BookingEndingSoon => 'Session ending soon',
            self::BookingEnded => 'Session ended',
            self::BookingCancelled => 'Booking cancelled',
            self::GuestAccountInvite => 'Guest: create an account',
            self::PassActivated => 'Pass activated',
            self::PassExpiring => 'Pass running out',
            self::MembershipActivated => 'Membership activated',
            self::MembershipRenewalDue => 'Membership renewal due',
            self::PassRenewalDue => 'Pass ending: renew',
            self::RenewalUpcoming => 'Automatic renewal coming up',
            self::RenewalFailed => 'Automatic renewal failed',
            self::StaffOrderAssigned => 'Order assigned to you',
            self::StaffTransferToReview => 'Bank transfer to check',
            self::StaffNewBooking => 'New booking',
            self::StaffBookingRequest => 'Booking request to approve',
            self::DocumentToSign => 'Document to sign',
            self::MailReceived => 'New mail arrived',
            self::MailScanned => 'Mail scanned',
            self::ComplianceDueSoon => 'Deadline coming up',
            self::ComplianceOverdue => 'Deadline missed',
            self::ConsultationConfirmed => 'Consultation confirmed',
            self::ConsultationReminder => 'Consultation reminder',
            self::ConsultationCancelled => 'Consultation cancelled',
            self::StaffNewConsultation => 'New consultation booked',
            self::AppointmentScheduled => 'Appointment booked',
            self::AppointmentReminder => 'Appointment reminder (day before)',
            self::AppointmentStartingSoon => 'Appointment reminder (1 hour before)',
            self::AppointmentChanged => 'Appointment time changed',
            self::AppointmentCancelled => 'Appointment cancelled',
            self::StaffAppointmentReschedule => 'Client asked to reschedule',
            self::StaffMailRequest => 'Mail request from a customer',
            self::StaffBookRequest => 'Library book requested',
            self::ScholarshipSubmitted => 'Scholarship application received',
            self::ScholarshipStatusChanged => 'Scholarship application update',
            self::ScholarshipDraftReminder => 'Scholarship deadline reminder',
        };
    }

    public function description(): string
    {
        return match ($this) {
            self::EmailVerification => 'Sent when a customer signs up, with a link to confirm their email.',
            self::PasswordReset => 'Sent when someone asks to reset a forgotten password.',
            self::StaffInvite => 'Sent to new team members so they can set their password.',
            self::PasswordChanged => 'Security alert after a password is changed or reset.',
            self::CustomerAdded => 'Sent to a customer a staff member added from the Customers page, with a link to set their password.',
            self::CustomerImported => 'Sent to customers added by import, with their email and temporary password. They choose their own password when they first sign in.',
            self::ReferralWelcome => "Sent to someone who signs up with a friend's referral link, with their personal discount code.",
            self::ReferralReward => 'Sent to a customer when a friend they referred makes their first payment, with their reward code.',
            self::WaitlistSpotOpen => 'Sent to people on the waitlist when a booking at their time is cancelled or released and there is room for them.',
            self::TeamInvite => 'Sent when a customer invites someone (an accountant or co-founder, say) to use their account.',
            self::CustomerMessage => 'Messages staff send to selected customers from the Customers page. Subject and message are what staff type.',
            self::InvoiceIssued => 'Sent when the team raises an invoice for a customer.',
            self::PaymentReceipt => 'Sent when a payment succeeds, with a link to the receipt.',
            self::TransferReceived => 'Confirms we received the details of a bank transfer and are checking it.',
            self::TransferRejected => "Sent when Finance can't confirm a bank transfer.",
            self::InvoiceReminder => 'Sent 3 days before an invoice is due, on the day, then 3 and 7 days after if it is still unpaid.',
            self::CheckoutNudge => 'Sent once when a booking, consultation, pass or membership was started but not paid for.',
            self::OrderReceived => 'Sent once an order is paid, confirming the team has it.',
            self::OrderUpdated => 'Sent when an order moves to a new customer-visible stage.',
            self::InfoRequested => 'Sent when the officer needs something from the customer.',
            self::OrderCompleted => 'Sent when an order is finished and documents are ready.',
            self::OrderMessage => 'Sent when the officer replies in the order chat.',
            self::BookingConfirmed => 'Sent when a booking is paid or approved, with the check-in code.',
            self::BookingAwaitingPayment => 'Sent when a space is held for someone paying by bank transfer.',
            self::BookingPendingApproval => 'Sent when a space needs approval before the booking is confirmed.',
            self::BookingReminder => 'Sent the day before a booking starts.',
            self::BookingEndingSoon => 'Sent shortly before a session ends: 15 minutes before for a few hours, 1 hour before for a day, 1 day before for a week, 3 days before for longer.',
            self::BookingEnded => 'Sent when a session ends, automatically at its end time or when staff end it early.',
            self::BookingCancelled => 'Sent when a booking is cancelled, with any refund due.',
            self::GuestAccountInvite => 'Sent to guests after they book, inviting them to create an account to manage bookings.',
            self::PassActivated => 'Sent when a customer buys a flexible pass such as 3 days a week.',
            self::PassExpiring => 'Sent a few days before a pass period ends while visits are left.',
            self::MembershipActivated => 'Sent when a membership starts.',
            self::MembershipRenewalDue => 'Sent before a membership renews, with the amount due.',
            self::PassRenewalDue => 'Sent 3 days before a pass ends, when it is not set to renew automatically.',
            self::RenewalUpcoming => 'Sent 3 days before a pass or membership renews automatically with a saved card.',
            self::RenewalFailed => 'Sent when the saved card could not be charged for a renewal.',
            self::StaffOrderAssigned => 'Tells an officer an order has been assigned to them.',
            self::StaffTransferToReview => 'Tells Finance a customer has reported a bank transfer to check.',
            self::StaffNewBooking => 'Tells the front desk about a new confirmed booking.',
            self::StaffBookingRequest => 'Tells the front desk a customer has asked to book a space that needs approval.',
            self::DocumentToSign => 'Sent when the team shares an agreement for the customer to read and sign online.',
            self::MailReceived => 'Sent when the front desk logs a letter or parcel for a virtual office customer.',
            self::MailScanned => 'Sent when a scan of a letter is ready to view.',
            self::ComplianceDueSoon => 'Sent 14 days and 3 days before a filing deadline on the customer\'s compliance calendar.',
            self::ComplianceOverdue => 'Sent once, the day after a filing deadline passes without being marked done.',
            self::ConsultationConfirmed => 'Sent when a consultation is paid for (or free) and confirmed.',
            self::ConsultationReminder => 'Sent the day before a consultation.',
            self::ConsultationCancelled => 'Sent when the customer or staff cancel a consultation.',
            self::StaffNewConsultation => 'Sent to staff who manage consultations when one is confirmed.',
            self::AppointmentScheduled => 'Sent when staff book an appointment with a client, with a link to confirm or ask to reschedule.',
            self::AppointmentReminder => 'Sent the day before an appointment (if it was booked more than a day ahead).',
            self::AppointmentStartingSoon => 'Sent about an hour before an appointment starts.',
            self::AppointmentChanged => 'Sent when staff move an appointment to a new time.',
            self::AppointmentCancelled => 'Sent when staff cancel an appointment.',
            self::StaffAppointmentReschedule => 'Tells the staff member running an appointment that the client asked to reschedule.',
            self::StaffBookRequest => 'Tells the front desk a customer has requested a library book to collect.',
            self::ScholarshipSubmitted => 'Sent when someone submits a scholarship application.',
            self::ScholarshipStatusChanged => 'Sent when staff move an application on (shortlisted, interview, accepted, waitlisted or not selected), with their message.',
            self::ScholarshipDraftReminder => 'Sent once to people with an unfinished application, 2 days before the deadline.',
            self::StaffMailRequest => 'Tells the front desk a customer wants mail collected, forwarded, scanned or shredded.',
        };
    }

    /**
     * Sign-in depends on these; turning them off is allowed but the admin is warned.
     */
    /**
     * Events that can also go out on WhatsApp, with the values their approved WhatsApp template
     * receives as {{1}}, {{2}}... in this order. Null means email only.
     *
     * @return list<string>|null
     */
    public function whatsappParameters(): ?array
    {
        return match ($this) {
            self::BookingConfirmed => ['first_name', 'space_name', 'booking_date', 'booking_time', 'check_in_code'],
            self::BookingReminder => ['first_name', 'space_name', 'booking_date', 'booking_time'],
            self::BookingEndingSoon => ['first_name', 'space_name', 'time_left', 'end_time'],
            self::BookingEnded => ['first_name', 'space_name', 'location_name'],
            self::CustomerMessage => ['first_name', 'message'],
            self::InvoiceIssued => ['first_name', 'invoice_number', 'amount', 'due_date'],
            self::InvoiceReminder => ['first_name', 'invoice_number', 'amount', 'when'],
            self::RenewalUpcoming => ['first_name', 'plan_name', 'renews_on', 'amount'],
            self::RenewalFailed => ['first_name', 'plan_name', 'amount'],
            self::OrderUpdated => ['first_name', 'service_name', 'order_reference', 'stage_name'],
            self::ScholarshipStatusChanged => ['first_name', 'programme_title', 'status'],
            self::InfoRequested => ['first_name', 'service_name', 'order_reference'],
            self::OrderCompleted => ['first_name', 'service_name', 'order_reference'],
            self::MailReceived => ['first_name', 'mail_kind', 'sender', 'mailbox_number'],
            self::ComplianceDueSoon, self::ComplianceOverdue => ['first_name', 'deadline', 'business_name', 'due_date'],
            self::ConsultationConfirmed, self::ConsultationReminder => ['first_name', 'consultation_name', 'consultation_date', 'consultation_time'],
            self::AppointmentScheduled, self::AppointmentReminder, self::AppointmentStartingSoon, self::AppointmentChanged => ['first_name', 'appointment_title', 'appointment_date', 'appointment_time'],
            default => null,
        };
    }

    /**
     * Events that can also go out by SMS, with the text message to send. Uses the same {{placeholders}}
     * as the email. Kept short and to plain characters, as each 160 characters is billed as a page.
     * Null means the event is never sent by SMS.
     */
    public function smsText(): ?string
    {
        return match ($this) {
            self::BookingAwaitingPayment => '{{app_name}}: Hi {{first_name}}, we are holding {{space_name}} for you on {{booking_date}}, {{booking_time}}. Pay by {{hold_expires}} to confirm. Ref {{booking_reference}}',
            self::BookingPendingApproval => '{{app_name}}: Hi {{first_name}}, we received your request for {{space_name}} on {{booking_date}}, {{booking_time}}. We will confirm it shortly. Ref {{booking_reference}}',
            self::BookingConfirmed => '{{app_name}}: Hi {{first_name}}, your booking for {{space_name}} on {{booking_date}}, {{booking_time}} is confirmed. Check-in code: {{check_in_code}}',
            self::BookingReminder => '{{app_name}}: Reminder, {{first_name}}. {{space_name}} at {{location_name}} tomorrow, {{booking_time}}. Check-in code: {{check_in_code}}',
            self::BookingEnded => '{{app_name}}: Thanks for coming in, {{first_name}}. Your {{space_name}} session has ended. We hope to see you again soon.',
            self::BookingCancelled => '{{app_name}}: Hi {{first_name}}, your booking {{booking_reference}} for {{space_name}} on {{booking_date}} has been cancelled. Refund: {{refund_amount}}',
            self::BookingEndingSoon => '{{app_name}}: Hi {{first_name}}, your {{space_name}} session ends in {{time_left}} ({{end_time}}). Ask at reception to extend.',
            self::CustomerMessage => '{{app_name}}: Hi {{first_name}}, {{message}}',
            self::WaitlistSpotOpen => '{{app_name}}: Good news, {{first_name}}! {{space_name}} is now free on {{booking_date}}, {{booking_time}}. Book soon, it goes to whoever books first.',
            self::InvoiceIssued => '{{app_name}}: Hi {{first_name}}, invoice {{invoice_number}} for {{amount}} is ready, due {{due_date}}. Pay online from your dashboard.',
            self::InvoiceReminder => '{{app_name}}: Hi {{first_name}}, invoice {{invoice_number}} for {{amount}} {{when}}. Pay online from your dashboard.',
            self::PaymentReceipt => '{{app_name}}: Thank you, {{first_name}}. We received {{amount}} for {{invoice_number}}. Receipt {{receipt_number}}.',
            self::TransferRejected => "{{app_name}}: Hi {{first_name}}, we couldn't confirm your transfer of {{amount}} for {{invoice_number}}. Please check your dashboard.",
            self::RenewalFailed => "{{app_name}}: Hi {{first_name}}, we couldn't renew your {{plan_name}} ({{amount}}). Please update your card from your dashboard.",
            self::PassExpiring => '{{app_name}}: Hi {{first_name}}, you have {{credits_left}} left on your {{pass_name}}, valid until {{valid_until}}.',
            self::OrderUpdated => '{{app_name}}: Hi {{first_name}}, your {{service_name}} order {{order_reference}} is now at: {{stage_name}}.',
            self::ScholarshipSubmitted => '{{app_name}}: Hi {{first_name}}, we received your {{programme_title}} application ({{application_reference}}). We will be in touch.',
            self::ScholarshipStatusChanged => '{{app_name}}: Hi {{first_name}}, your {{programme_title}} application is now: {{status}}. Details in your dashboard.',
            self::ScholarshipDraftReminder => '{{app_name}}: Hi {{first_name}}, your {{programme_title}} application is not submitted yet. The deadline is {{deadline}}.',
            self::InfoRequested => '{{app_name}}: Hi {{first_name}}, we need some information for your {{service_name}} order {{order_reference}}. Please check your dashboard.',
            self::OrderCompleted => '{{app_name}}: Good news, {{first_name}}! Your {{service_name}} order {{order_reference}} is complete. Your documents are in your dashboard.',
            self::MailReceived => '{{app_name}}: Hi {{first_name}}, a {{mail_kind}} from {{sender}} arrived for mailbox {{mailbox_number}}.',
            self::ComplianceDueSoon => '{{app_name}}: Reminder, {{first_name}}. {{deadline}} for {{business_name}} is due {{due_date}} ({{days_left}}).',
            self::ComplianceOverdue => '{{app_name}}: {{first_name}}, {{deadline}} for {{business_name}} was due {{due_date}}. File it soon to avoid penalties.',
            self::ConsultationConfirmed => '{{app_name}}: Hi {{first_name}}, your {{consultation_name}} is confirmed for {{consultation_date}}, {{consultation_time}} ({{consultation_mode}}).',
            self::ConsultationReminder => '{{app_name}}: Reminder, {{first_name}}. Your {{consultation_name}} is tomorrow, {{consultation_time}} ({{consultation_mode}}).',
            self::ConsultationCancelled => '{{app_name}}: Hi {{first_name}}, your {{consultation_name}} on {{consultation_date}} has been cancelled. Refund: {{refund_amount}}',
            self::AppointmentScheduled => '{{app_name}}: Hi {{first_name}}, {{staff_name}} booked "{{appointment_title}}" with you on {{appointment_date}}, {{appointment_time}} ({{appointment_mode}}).',
            self::AppointmentReminder => '{{app_name}}: Reminder, {{first_name}}. "{{appointment_title}}" with {{staff_name}} is tomorrow, {{appointment_time}} ({{appointment_mode}}).',
            self::AppointmentStartingSoon => '{{app_name}}: {{first_name}}, "{{appointment_title}}" with {{staff_name}} starts soon: {{appointment_time}}.',
            self::AppointmentChanged => '{{app_name}}: Hi {{first_name}}, "{{appointment_title}}" has moved to {{appointment_date}}, {{appointment_time}}.',
            self::AppointmentCancelled => '{{app_name}}: Hi {{first_name}}, "{{appointment_title}}" on {{appointment_date}} has been cancelled.',
            default => null,
        };
    }

    /**
     * SMS events switched on until an admin chooses otherwise.
     *
     * @return list<self>
     */
    public static function defaultSmsEvents(): array
    {
        return [self::BookingConfirmed, self::BookingEnded, self::BookingCancelled, self::InvoiceReminder, self::OrderCompleted, self::MailReceived, self::ComplianceOverdue, self::AppointmentStartingSoon, self::WaitlistSpotOpen];
    }

    public function isEssential(): bool
    {
        return in_array($this, [self::EmailVerification, self::PasswordReset, self::StaffInvite], true);
    }

    /**
     * @return array<string, string> placeholder => what it contains
     */
    public function placeholders(): array
    {
        $common = ['name' => "Recipient's full name", 'first_name' => "Recipient's first name", 'app_name' => 'Your business name (Reenite)'];
        $booking = [
            'booking_reference' => 'Booking number', 'space_name' => 'Space', 'location_name' => 'Location',
            'location_address' => 'Location address', 'booking_date' => 'Date', 'booking_time' => 'Start and end time', 'guests' => 'Number of people',
        ];

        $renewal = ['plan_name' => 'Pass or membership', 'renews_on' => 'Date the next period starts', 'amount' => 'Price of the next period', 'card' => 'Saved card, e.g. Visa •••• 4081'];
        $compliance = ['business_name' => 'Business', 'deadline' => 'What is due, e.g. File VAT return', 'period' => 'Period it covers, e.g. October 2026', 'due_date' => 'Due date', 'days_left' => 'e.g. "in 3 days" or "2 days ago"', 'authority' => 'Who it is filed with'];
        $consultation = ['consultation_reference' => 'Consultation number', 'consultation_name' => 'Type of consultation', 'consultation_date' => 'Date', 'consultation_time' => 'Start and end time', 'consultation_mode' => 'In person, video call or phone call', 'meeting_details' => 'Where or how to join', 'topic' => 'What they want to discuss'];

        $appointment = [
            'appointment_reference' => 'Appointment number', 'appointment_title' => 'What the appointment is for', 'appointment_date' => 'Date',
            'appointment_time' => 'Start and end time', 'appointment_mode' => 'In person, phone call or video call', 'meeting_details' => 'Where or how to join',
            'staff_name' => 'Who they are meeting', 'punctuality' => 'Your timekeeping rule, from the appointment settings',
        ];

        $mail = ['mailbox_number' => 'Mailbox number, e.g. RN-0012', 'business_name' => 'Name on the mailbox', 'mail_kind' => 'Letter, parcel or official letter', 'sender' => 'Who sent it', 'received_date' => 'Date it arrived'];

        return match ($this) {
            self::EmailVerification, self::PasswordReset => $common + ['expires_minutes' => 'Minutes until the link expires'],
            self::StaffInvite => $common + ['role' => 'Their staff role', 'invited_by' => 'Who invited them', 'expires_minutes' => 'Minutes until the link expires'],
            self::PasswordChanged => $common + ['changed_at' => 'Date and time of the change'],
            self::CustomerImported => $common + ['email' => 'The email they sign in with', 'temporary_password' => 'The temporary password staff set for the import'],
            self::CustomerAdded => $common + ['email' => 'The email they sign in with', 'added_by' => 'The staff member who added them', 'expires_minutes' => 'Minutes until the link expires'],
            self::ReferralWelcome => $common + ['referrer_name' => 'The friend who referred them', 'coupon_code' => 'Their discount code', 'amount' => 'Discount amount', 'min_spend' => 'Minimum spend, or "any purchase"', 'expires_on' => 'Date the code expires'],
            self::ReferralReward => $common + ['friend_name' => 'The friend who signed up', 'coupon_code' => 'Their reward code', 'amount' => 'Reward amount', 'min_spend' => 'Minimum spend, or "any purchase"', 'expires_on' => 'Date the code expires'],
            self::WaitlistSpotOpen => $common + $booking,
            self::TeamInvite => $common + ['owner_name' => 'Who invited them', 'role' => 'Manager or Viewer', 'role_detail' => 'What that role can do', 'expires_days' => 'Days until the invitation expires'],
            self::CustomerMessage => $common + ['subject' => 'The subject staff typed', 'message' => 'The message staff typed'],
            self::InvoiceIssued => $common + ['invoice_number' => 'Invoice number', 'amount' => 'Amount due', 'due_date' => 'Due date'],
            self::PaymentReceipt => $common + ['invoice_number' => 'Invoice number', 'amount' => 'Amount paid', 'receipt_number' => 'Receipt number', 'payment_method' => 'How they paid'],
            self::TransferReceived => $common + ['invoice_number' => 'Invoice number', 'amount' => 'Amount transferred'],
            self::TransferRejected => $common + ['invoice_number' => 'Invoice number', 'amount' => 'Amount transferred', 'reason' => 'Why it was rejected'],
            self::InvoiceReminder => $common + ['invoice_number' => 'Invoice number', 'amount' => 'Amount due', 'due_date' => 'Due date', 'when' => 'e.g. "is due in 3 days" or "was due 7 days ago"', 'for' => 'What the invoice is for'],
            self::CheckoutNudge => $common + ['item' => 'What they were buying', 'detail' => 'e.g. "The time is still free"'],
            self::OrderReceived => $common + ['order_reference' => 'Order number', 'service_name' => 'Service', 'due_date' => 'Expected completion date'],
            self::OrderUpdated => $common + ['order_reference' => 'Order number', 'service_name' => 'Service', 'stage_name' => 'New stage'],
            self::InfoRequested => $common + ['order_reference' => 'Order number', 'service_name' => 'Service', 'message' => "The officer's request", 'officer_name' => 'Officer name'],
            self::OrderCompleted => $common + ['order_reference' => 'Order number', 'service_name' => 'Service'],
            self::OrderMessage => $common + ['order_reference' => 'Order number', 'service_name' => 'Service', 'message' => 'The message', 'officer_name' => 'Officer name'],
            self::BookingConfirmed => $common + $booking + ['amount' => 'Amount paid', 'check_in_code' => 'Code to show at reception', 'cancellation_policy' => 'Cancellation terms'],
            self::BookingAwaitingPayment => $common + $booking + ['amount' => 'Amount due', 'hold_expires' => 'When the hold ends'],
            self::BookingPendingApproval => $common + $booking,
            self::BookingReminder => $common + $booking + ['check_in_code' => 'Code to show at reception'],
            self::BookingEndingSoon => $common + $booking + ['time_left' => 'e.g. 15 minutes or 3 days', 'end_time' => 'When it ends, e.g. 5:00pm today'],
            self::BookingEnded => $common + $booking + ['end_time' => 'When it ended'],
            self::BookingCancelled => $common + $booking + ['refund_amount' => 'Refund due (or "No refund")', 'reason' => 'Why it was cancelled'],
            self::GuestAccountInvite => $common + ['booking_reference' => 'Booking number', 'email' => 'The email they booked with'],
            self::PassActivated => $common + ['pass_name' => 'Pass', 'allowance' => 'e.g. 3 visits a week', 'valid_until' => 'End of the current period', 'amount' => 'Amount paid'],
            self::PassExpiring => $common + ['pass_name' => 'Pass', 'credits_left' => 'Visits or hours left', 'valid_until' => 'End of the current period'],
            self::MembershipActivated => $common + ['plan_name' => 'Membership', 'discount' => 'Booking discount, e.g. 15%', 'renews_on' => 'Renewal date', 'amount' => 'Amount paid'],
            self::MembershipRenewalDue => $common + ['plan_name' => 'Membership', 'renews_on' => 'Renewal date', 'amount' => 'Amount due'],
            self::PassRenewalDue => $common + ['plan_name' => 'Pass', 'renews_on' => 'Date it ends', 'amount' => 'Price of the next period'],
            self::RenewalUpcoming => $common + $renewal,
            self::RenewalFailed => $common + $renewal + ['reason' => "The bank's reason", 'next_try' => 'When we will try again'],
            self::StaffOrderAssigned => $common + ['order_reference' => 'Order number', 'service_name' => 'Service', 'customer_name' => 'Customer', 'due_date' => 'Due date', 'assigned_by' => 'Who assigned it'],
            self::StaffTransferToReview => $common + ['invoice_number' => 'Invoice number', 'amount' => 'Amount transferred', 'customer_name' => 'Customer'],
            self::StaffNewBooking => $common + $booking + ['customer_name' => 'Customer or guest', 'amount' => 'Amount paid'],
            self::StaffBookingRequest => $common + $booking + ['customer_name' => 'Customer or guest', 'amount' => 'Price quoted'],
            self::DocumentToSign => $common + ['document_title' => 'Name of the document'],
            self::MailReceived, self::MailScanned => $common + $mail,
            self::StaffBookRequest => $common + ['customer_name' => 'Customer', 'book_title' => 'Book', 'book_author' => 'Author'],
            self::ScholarshipSubmitted => $common + ['programme_title' => 'Scholarship', 'application_reference' => 'Application number'],
            self::ScholarshipStatusChanged => $common + ['programme_title' => 'Scholarship', 'application_reference' => 'Application number', 'status' => 'New status', 'message' => 'The message staff wrote (or the standard one for the status)'],
            self::ScholarshipDraftReminder => $common + ['programme_title' => 'Scholarship', 'deadline' => 'Closing date and time'],
            self::StaffMailRequest => $common + $mail + ['customer_name' => 'Customer', 'request' => 'What they asked for', 'request_note' => 'Their note, e.g. a forwarding address'],
            self::ComplianceDueSoon, self::ComplianceOverdue => $common + $compliance,
            self::ConsultationConfirmed, self::ConsultationReminder => $common + $consultation,
            self::ConsultationCancelled => $common + $consultation + ['refund_amount' => 'Refund due (or "No refund")', 'reason' => 'Why it was cancelled'],
            self::StaffNewConsultation => $common + $consultation + ['customer_name' => 'Customer', 'amount' => 'Amount paid'],
            self::AppointmentScheduled, self::AppointmentReminder, self::AppointmentStartingSoon, self::AppointmentChanged => $common + $appointment,
            self::AppointmentCancelled => $common + $appointment + ['reason' => 'Why it was cancelled'],
            self::StaffAppointmentReschedule => $common + $appointment + ['client_name' => 'Client', 'client_phone' => 'Client phone', 'note' => "The client's note"],
        };
    }

    /**
     * @return array{subject: string, heading: string, body: string, button_text: string|null, footer: string|null}
     */
    public function defaults(): array
    {
        return match ($this) {
            self::EmailVerification => [
                'subject' => 'Confirm your email for {{app_name}}',
                'heading' => 'Welcome, {{first_name}}!',
                'body' => "Thanks for creating your {{app_name}} account. Please confirm your email address so we can keep you updated about your orders and bookings.\n\nThis link expires in {{expires_minutes}} minutes.",
                'button_text' => 'Confirm my email',
                'footer' => "If you didn't create an account, you can safely ignore this email.",
            ],
            self::PasswordReset => [
                'subject' => 'Reset your {{app_name}} password',
                'heading' => 'Hi {{first_name}},',
                'body' => "We received a request to reset the password for your {{app_name}} account.\n\nThis link expires in {{expires_minutes}} minutes.",
                'button_text' => 'Choose a new password',
                'footer' => "If you didn't ask for this, you can ignore this email. Your password won't change.",
            ],
            self::CustomerMessage => [
                'subject' => '{{subject}}',
                'heading' => 'Hi {{first_name}},',
                'body' => '{{message}}',
                'button_text' => null,
                'footer' => 'You are receiving this because you have an account with {{app_name}}.',
            ],
            self::ReferralWelcome => [
                'subject' => '{{referrer_name}} sent you {{amount}} off at {{app_name}}',
                'heading' => 'Welcome, {{first_name}}!',
                'body' => "{{referrer_name}} invited you to {{app_name}}, so here is {{amount}} off your first purchase: business registration, workspace bookings, passes or anything else.\n\nYour code is {{coupon_code}}. Enter it at checkout. It works on {{min_spend}} and expires on {{expires_on}}.",
                'button_text' => 'Explore {{app_name}}',
                'footer' => 'The code is for your account only.',
            ],
            self::ReferralReward => [
                'subject' => 'You earned {{amount}} off: thanks for referring {{friend_name}}',
                'heading' => 'Thank you, {{first_name}}!',
                'body' => "{{friend_name}} made their first purchase with {{app_name}}, so here is {{amount}} off your next one.\n\nYour code is {{coupon_code}}. Enter it at checkout. It works on {{min_spend}} and expires on {{expires_on}}.\n\nKeep sharing your link to earn more.",
                'button_text' => 'Share my link',
                'footer' => 'The code is for your account only.',
            ],
            self::WaitlistSpotOpen => [
                'subject' => 'A spot opened up: {{space_name}} on {{booking_date}}',
                'heading' => 'Good news, {{first_name}}!',
                'body' => "A booking was cancelled, so {{space_name}} at {{location_name}} is free on {{booking_date}}, {{booking_time}}, the time you were waiting for.\n\nIt goes to whoever books first, so book soon if you still want it.",
                'button_text' => 'Book now',
                'footer' => "You're getting this because you joined the waitlist. You can leave it from your dashboard.",
            ],
            self::TeamInvite => [
                'subject' => '{{owner_name}} invited you to their {{app_name}} account',
                'heading' => 'Hello,',
                'body' => "{{owner_name}} has invited you to their {{app_name}} account as a {{role}}. {{role_detail}}\n\nSign in or create an account with this email address to accept. The invitation expires in {{expires_days}} days.",
                'button_text' => 'Accept invitation',
                'footer' => "If you don't know {{owner_name}}, you can ignore this email.",
            ],
            self::StaffInvite => [
                'subject' => "You've been invited to the {{app_name}} team",
                'heading' => 'Welcome to the team, {{first_name}}!',
                'body' => "{{invited_by}} has added you to {{app_name}} as {{role}}.\n\nSet your password to sign in to the admin console. This link expires in {{expires_minutes}} minutes.",
                'button_text' => 'Set my password',
                'footer' => 'If you think this was sent by mistake, please let us know.',
            ],
            self::CustomerImported => [
                'subject' => 'Your {{app_name}} account is ready',
                'heading' => 'Welcome, {{first_name}}!',
                'body' => "We've moved to a new {{app_name}} website, and your account is ready for you.\n\nSign in with your email address, {{email}}, and this temporary password: {{temporary_password}}\n\nYou'll be asked to choose your own password straight after you sign in.",
                'button_text' => 'Sign in',
                'footer' => "If you weren't expecting this, you can ignore this email or let us know.",
            ],
            self::CustomerAdded => [
                'subject' => 'Your {{app_name}} account is ready',
                'heading' => 'Welcome, {{first_name}}!',
                'body' => "{{added_by}} has created a {{app_name}} account for you with {{email}}.\n\nSet your password to see your bookings, orders and invoices in one place. This link expires in {{expires_minutes}} minutes. If it runs out, use \"Forgot password\" on the sign-in page.",
                'button_text' => 'Set my password',
                'footer' => "If you weren't expecting this, you can ignore this email or let us know.",
            ],
            self::PasswordChanged => [
                'subject' => 'Your {{app_name}} password was changed',
                'heading' => 'Hi {{first_name}},',
                'body' => 'The password for your {{app_name}} account was changed on {{changed_at}}.',
                'button_text' => 'Sign in',
                'footer' => "If you didn't make this change, reset your password straight away and contact us.",
            ],
            self::InvoiceIssued => [
                'subject' => 'Invoice {{invoice_number}} from {{app_name}}',
                'heading' => 'Hi {{first_name}},',
                'body' => "We've sent you invoice {{invoice_number}} for {{amount}}, due by {{due_date}}.\n\nYou can pay online or by bank transfer from your dashboard.",
                'button_text' => 'View and pay',
                'footer' => 'Questions about this invoice? Just reply to this email.',
            ],
            self::PaymentReceipt => [
                'subject' => 'Receipt {{receipt_number}}: payment received',
                'heading' => 'Thank you, {{first_name}}!',
                'body' => "We've received your payment of {{amount}} for invoice {{invoice_number}} by {{payment_method}}.\n\nYour receipt number is {{receipt_number}}.",
                'button_text' => 'View receipt',
                'footer' => 'Keep this email for your records.',
            ],
            self::TransferReceived => [
                'subject' => "We've received your transfer details",
                'heading' => 'Hi {{first_name}},',
                'body' => "Thanks for letting us know about your {{amount}} transfer for invoice {{invoice_number}}.\n\nOur finance team will confirm it shortly, usually within one working day. We'll email you as soon as it's done.",
                'button_text' => 'View invoice',
                'footer' => null,
            ],
            self::TransferRejected => [
                'subject' => "We couldn't confirm your transfer for {{invoice_number}}",
                'heading' => 'Hi {{first_name}},',
                'body' => "We couldn't confirm your {{amount}} bank transfer for invoice {{invoice_number}}.\n\nReason: {{reason}}\n\nPlease check the details and send them again (a receipt helps), or pay online.",
                'button_text' => 'View invoice',
                'footer' => 'If you think this is a mistake, reply to this email and we will look into it.',
            ],
            self::OrderReceived => [
                'subject' => "We've got your order {{order_reference}}",
                'heading' => 'Thanks, {{first_name}}!',
                'body' => "Your payment for {{service_name}} is confirmed and our team has started on order {{order_reference}}.\n\nWe expect to finish by {{due_date}}. You can follow every step from your dashboard.",
                'button_text' => 'Track my order',
                'footer' => "If anything's missing, your officer will message you.",
            ],
            self::OrderUpdated => [
                'subject' => 'Update on {{order_reference}}: {{stage_name}}',
                'heading' => 'Hi {{first_name}},',
                'body' => 'Good news: your {{service_name}} order {{order_reference}} has moved to "{{stage_name}}".',
                'button_text' => 'View progress',
                'footer' => null,
            ],
            self::InfoRequested => [
                'subject' => 'Action needed on {{order_reference}}',
                'heading' => 'Hi {{first_name}},',
                'body' => "{{officer_name}} needs something from you to continue your {{service_name}} order:\n\n{{message}}",
                'button_text' => 'Respond now',
                'footer' => 'Your order is paused until we hear back.',
            ],
            self::OrderCompleted => [
                'subject' => 'Done! Your {{service_name}} is complete',
                'heading' => 'Congratulations, {{first_name}}!',
                'body' => 'Order {{order_reference}} is complete. Your documents are ready to download from your dashboard.',
                'button_text' => 'Get my documents',
                'footer' => "Thank you for choosing {{app_name}}. Building a business? Don't build alone.",
            ],
            self::OrderMessage => [
                'subject' => 'New message about {{order_reference}}',
                'heading' => 'Hi {{first_name}},',
                'body' => "{{officer_name}} wrote:\n\n{{message}}",
                'button_text' => 'Reply',
                'footer' => null,
            ],
            self::BookingConfirmed => [
                'subject' => "You're booked: {{space_name}} on {{booking_date}}",
                'heading' => "You're all set, {{first_name}}!",
                'body' => "Your booking {{booking_reference}} is confirmed.\n\n{{space_name}}, {{location_name}}\n{{booking_date}}, {{booking_time}}\nPeople: {{guests}}\nPaid: {{amount}}\n\nShow this code at reception when you arrive: {{check_in_code}}\n\nFind us at {{location_address}}.",
                'button_text' => 'View booking',
                'footer' => 'Cancellation terms: {{cancellation_policy}}',
            ],
            self::BookingAwaitingPayment => [
                'subject' => 'Your {{space_name}} booking is on hold',
                'heading' => 'Hi {{first_name}},',
                'body' => "We're holding {{space_name}} at {{location_name}} for you on {{booking_date}}, {{booking_time}}.\n\nPay {{amount}} before {{hold_expires}} to confirm booking {{booking_reference}}. After that the space is released.",
                'button_text' => 'Pay now',
                'footer' => 'Paying by bank transfer? Tell us once you have sent it and we will confirm it.',
            ],
            self::BookingPendingApproval => [
                'subject' => "We've received your booking request {{booking_reference}}",
                'heading' => 'Thanks, {{first_name}}!',
                'body' => "You've asked to book {{space_name}} at {{location_name}} on {{booking_date}}, {{booking_time}} for {{guests}}.\n\nOur team will review it and get back to you shortly, usually within one working day.",
                'button_text' => 'View request',
                'footer' => null,
            ],
            self::BookingReminder => [
                'subject' => 'See you tomorrow at {{location_name}}',
                'heading' => 'Hi {{first_name}},',
                'body' => "A reminder that you've booked {{space_name}} for {{booking_date}}, {{booking_time}}.\n\nWe're at {{location_address}}. Show your booking code at reception when you arrive.",
                'button_text' => 'View booking',
                'footer' => "Can't make it? You can cancel from your booking page.",
            ],
            self::BookingEndingSoon => [
                'subject' => 'Your {{space_name}} session ends in {{time_left}}',
                'heading' => 'Hi {{first_name}},',
                'body' => "Just a heads-up: your {{space_name}} session at {{location_name}} ends at {{end_time}}.\n\nNeed more time? Book again before you go and keep your spot.",
                'button_text' => 'View booking',
                'footer' => 'Please leave your space tidy for the next person. Thank you!',
            ],
            self::BookingEnded => [
                'subject' => 'Thanks for working at {{location_name}}',
                'heading' => 'Hi {{first_name}},',
                'body' => "Your {{space_name}} session ({{booking_reference}}) ended at {{end_time}}.\n\nThank you for spending your time with us. How did it go? A quick star rating helps us improve and helps others choose.",
                'button_text' => 'Rate your visit',
                'footer' => null,
            ],
            self::BookingCancelled => [
                'subject' => 'Booking {{booking_reference}} cancelled',
                'heading' => 'Hi {{first_name}},',
                'body' => "Your booking for {{space_name}} on {{booking_date}}, {{booking_time}} has been cancelled.\n\n{{reason}}\n\nRefund: {{refund_amount}}",
                'button_text' => 'Book again',
                'footer' => 'Refunds usually reach your account within 5 to 10 working days.',
            ],
            self::GuestAccountInvite => [
                'subject' => 'Keep track of your {{app_name}} bookings',
                'heading' => 'Thanks for booking, {{first_name}}!',
                'body' => "Create a free {{app_name}} account with {{email}} to see booking {{booking_reference}} and all your future bookings in one place, rebook in a click and download receipts.\n\nYour existing bookings will be added to your account automatically.",
                'button_text' => 'Create my account',
                'footer' => 'No account? No problem. You can still use the links in your booking emails.',
            ],
            self::PassActivated => [
                'subject' => 'Your {{pass_name}} pass is active',
                'heading' => 'Welcome aboard, {{first_name}}!',
                'body' => "Your {{pass_name}} pass is ready: {{allowance}}.\n\nThis period runs until {{valid_until}}. Book a space from your dashboard and your visits are used automatically.\n\nPaid: {{amount}}",
                'button_text' => 'Book a space',
                'footer' => null,
            ],
            self::PassExpiring => [
                'subject' => 'You have {{credits_left}} left on your {{pass_name}} pass',
                'heading' => 'Hi {{first_name}},',
                'body' => 'Your {{pass_name}} pass period ends on {{valid_until}} and you still have {{credits_left}} left. Book now so they don\'t go to waste.',
                'button_text' => 'Book a space',
                'footer' => 'Unused visits do not roll over to the next period.',
            ],
            self::MembershipActivated => [
                'subject' => 'Welcome to {{app_name}} {{plan_name}}',
                'heading' => "You're a member, {{first_name}}!",
                'body' => "Your {{plan_name}} membership is active. You now get {{discount}} off every booking, applied automatically.\n\nPaid: {{amount}}. Your membership renews on {{renews_on}}.",
                'button_text' => 'See my membership',
                'footer' => null,
            ],
            self::MembershipRenewalDue => [
                'subject' => 'Your {{plan_name}} membership renews on {{renews_on}}',
                'heading' => 'Hi {{first_name}},',
                'body' => 'Your {{plan_name}} membership renews on {{renews_on}}. Pay {{amount}} to keep your member discount and perks.',
                'button_text' => 'Renew now',
                'footer' => "If you don't renew, your membership ends on that date.",
            ],
            self::PassRenewalDue => [
                'subject' => 'Your {{plan_name}} pass ends on {{renews_on}}',
                'heading' => 'Hi {{first_name}},',
                'body' => "Your {{plan_name}} pass ends on {{renews_on}}. Renew for {{amount}} to keep booking with it; the new period starts when this one ends, so you lose nothing by renewing early.\n\nTip: switch on automatic renewal and we'll take care of it every time.",
                'button_text' => 'Renew my pass',
                'footer' => null,
            ],
            self::RenewalUpcoming => [
                'subject' => 'Your {{plan_name}} renews on {{renews_on}}',
                'heading' => 'Hi {{first_name}},',
                'body' => "Just a heads-up: your {{plan_name}} renews automatically on {{renews_on}}. We'll charge {{amount}} to your {{card}}.\n\nNothing to do if that's fine. To stop it or use another card, change it in your dashboard before then.",
                'button_text' => 'Manage renewal',
                'footer' => 'You can turn automatic renewal off at any time.',
            ],
            self::RenewalFailed => [
                'subject' => "We couldn't renew your {{plan_name}}",
                'heading' => 'Hi {{first_name}},',
                'body' => "We tried to charge {{amount}} to your {{card}} to renew your {{plan_name}}, but it didn't go through.\n\nThe bank said: {{reason}}\n\n{{next_try}} You can also pay now with another card or by bank transfer.",
                'button_text' => 'Pay now',
                'footer' => 'Your benefits continue until the end of your current period.',
            ],
            self::StaffOrderAssigned => [
                'subject' => 'New order for you: {{order_reference}}',
                'heading' => 'Hi {{first_name}},',
                'body' => "{{assigned_by}} has assigned you {{service_name}} for {{customer_name}} (order {{order_reference}}).\n\nIt's due by {{due_date}}.",
                'button_text' => 'Open the order',
                'footer' => null,
            ],
            self::StaffTransferToReview => [
                'subject' => 'Transfer to check: {{amount}} for {{invoice_number}}',
                'heading' => 'Hi {{first_name}},',
                'body' => '{{customer_name}} has reported a {{amount}} bank transfer for invoice {{invoice_number}}. Please check it against the bank statement.',
                'button_text' => 'Review transfer',
                'footer' => null,
            ],
            self::StaffNewBooking => [
                'subject' => 'New booking: {{space_name}}, {{booking_date}}',
                'heading' => 'New booking {{booking_reference}}',
                'body' => "{{customer_name}} booked {{space_name}} at {{location_name}}.\n\n{{booking_date}}, {{booking_time}}\nPeople: {{guests}}\nPaid: {{amount}}",
                'button_text' => 'View booking',
                'footer' => null,
            ],
            self::StaffBookingRequest => [
                'subject' => 'Booking request to approve: {{space_name}}, {{booking_date}}',
                'heading' => 'Booking request {{booking_reference}}',
                'body' => "{{customer_name}} has asked to book {{space_name}} at {{location_name}}.\n\n{{booking_date}}, {{booking_time}}\nPeople: {{guests}}\nPrice: {{amount}}\n\nApprove it and they'll be asked to pay, or decline it with a reason.",
                'button_text' => 'Review request',
                'footer' => null,
            ],
            self::DocumentToSign => [
                'subject' => 'Please sign: {{document_title}}',
                'heading' => 'Hi {{first_name}},',
                'body' => "{{app_name}} has shared \"{{document_title}}\" for you to read and sign.\n\nIt's already signed on our side. Add your signature online in a minute, then download your signed copy any time from your dashboard.",
                'button_text' => 'Read and sign',
                'footer' => 'Questions about this document? Just reply to this email.',
            ],
            self::MailReceived => [
                'subject' => 'New mail for {{business_name}}',
                'heading' => 'You have mail, {{first_name}}',
                'body' => "New {{mail_kind}} from {{sender}} arrived for mailbox {{mailbox_number}} on {{received_date}}.\n\nTell us what to do with it: hold it for collection, forward it, scan it or shred it.",
                'button_text' => 'Open my mailbox',
                'footer' => 'We keep mail safe at the front desk until you tell us what to do.',
            ],
            self::MailScanned => [
                'subject' => 'Your scan is ready: {{mail_kind}} from {{sender}}',
                'heading' => 'Hi {{first_name}},',
                'body' => "We've scanned the {{mail_kind}} from {{sender}} that arrived on {{received_date}}. You can read it in your mailbox now.\n\nWe're still holding the original. Let us know if you'd like it collected, forwarded or shredded.",
                'button_text' => 'Read the scan',
                'footer' => null,
            ],
            self::ComplianceDueSoon => [
                'subject' => '{{deadline}} for {{business_name}} is due {{days_left}}',
                'heading' => 'Hi {{first_name}},',
                'body' => "A deadline for {{business_name}} is coming up:\n\n{{deadline}} ({{period}}), due {{due_date}}, {{days_left}}. It is filed with the {{authority}}.\n\nIf it's already done, mark it done on your compliance calendar. If you'd like us to handle it, message your officer.",
                'button_text' => 'Open my compliance calendar',
                'footer' => 'Dates are worked out from your business details. Your officer can confirm the exact date.',
            ],
            self::ComplianceOverdue => [
                'subject' => 'Missed deadline: {{deadline}} for {{business_name}}',
                'heading' => 'Hi {{first_name}},',
                'body' => "{{deadline}} ({{period}}) for {{business_name}} was due on {{due_date}} and isn't marked done yet.\n\nLate filing can attract penalties from the {{authority}}, so it's worth sorting out soon. We can file it for you: message your officer and we'll take it from there.",
                'button_text' => 'See what to do',
                'footer' => 'Already filed it? Mark it done on your compliance calendar and we will stop reminding you.',
            ],
            self::ConsultationConfirmed => [
                'subject' => 'Confirmed: {{consultation_name}} on {{consultation_date}}',
                'heading' => "You're booked in, {{first_name}}",
                'body' => "Your {{consultation_name}} is confirmed.\n\nWhen: {{consultation_date}}, {{consultation_time}}\nHow: {{consultation_mode}}\n{{meeting_details}}\n\nYou said you'd like to discuss: {{topic}}\n\nReference: {{consultation_reference}}",
                'button_text' => 'View my consultation',
                'footer' => 'Need to change it? Cancel from your dashboard at least 24 hours before for a full refund.',
            ],
            self::ConsultationReminder => [
                'subject' => 'Tomorrow: {{consultation_name}} at {{consultation_time}}',
                'heading' => 'See you tomorrow, {{first_name}}',
                'body' => "A reminder about your {{consultation_name}} on {{consultation_date}}, {{consultation_time}}.\n\nHow: {{consultation_mode}}\n{{meeting_details}}\n\nHave any documents you want to discuss to hand.",
                'button_text' => 'View my consultation',
                'footer' => null,
            ],
            self::ConsultationCancelled => [
                'subject' => 'Cancelled: {{consultation_name}} on {{consultation_date}}',
                'heading' => 'Hi {{first_name}},',
                'body' => "Your {{consultation_name}} on {{consultation_date}}, {{consultation_time}} ({{consultation_reference}}) has been cancelled.\n\nReason: {{reason}}\nRefund: {{refund_amount}}",
                'button_text' => 'Book another time',
                'footer' => 'Refunds to a card usually arrive within 5 to 10 working days.',
            ],
            self::StaffNewConsultation => [
                'subject' => 'New consultation: {{consultation_name}} on {{consultation_date}}',
                'heading' => 'Hi {{first_name}},',
                'body' => "{{customer_name}} booked a {{consultation_name}} ({{consultation_reference}}).\n\nWhen: {{consultation_date}}, {{consultation_time}}\nHow: {{consultation_mode}}\nPaid: {{amount}}\nTopic: {{topic}}\n\nAssign an officer and, for video calls, add the meeting link.",
                'button_text' => 'Open the consultation',
                'footer' => null,
            ],
            self::AppointmentScheduled => [
                'subject' => 'Your appointment: {{appointment_title}} on {{appointment_date}}',
                'heading' => 'Hi {{first_name}},',
                'body' => "We've booked an appointment with you.\n\nWhat: {{appointment_title}}\nWhen: {{appointment_date}}, {{appointment_time}}\nHow: {{appointment_mode}}\n{{meeting_details}}\nWith: {{staff_name}}\n\n{{punctuality}}\n\nPlease let us know you can make it, or ask for another time.",
                'button_text' => 'Confirm or reschedule',
                'footer' => 'Reference: {{appointment_reference}}',
            ],
            self::AppointmentReminder => [
                'subject' => 'Tomorrow: {{appointment_title}} at {{appointment_time}}',
                'heading' => 'See you tomorrow, {{first_name}}',
                'body' => "A reminder about your appointment on {{appointment_date}}, {{appointment_time}}.\n\nWhat: {{appointment_title}}\nHow: {{appointment_mode}}\n{{meeting_details}}\n\n{{punctuality}}",
                'button_text' => "Confirm I'll be there",
                'footer' => "Can't make it? Use the button to ask for another time, so we can offer your slot to someone else.",
            ],
            self::AppointmentStartingSoon => [
                'subject' => 'In an hour: {{appointment_title}} at {{appointment_time}}',
                'heading' => 'Starting soon, {{first_name}}',
                'body' => "Your appointment starts in about an hour: {{appointment_time}} today.\n\nHow: {{appointment_mode}}\n{{meeting_details}}\n\n{{punctuality}}",
                'button_text' => 'View appointment',
                'footer' => null,
            ],
            self::AppointmentChanged => [
                'subject' => 'New time: {{appointment_title}} on {{appointment_date}}',
                'heading' => 'Hi {{first_name}},',
                'body' => "Your appointment has moved to a new time.\n\nWhat: {{appointment_title}}\nWhen: {{appointment_date}}, {{appointment_time}}\nHow: {{appointment_mode}}\n{{meeting_details}}\n\n{{punctuality}}\n\nPlease confirm the new time works for you.",
                'button_text' => 'Confirm or reschedule',
                'footer' => 'Reference: {{appointment_reference}}',
            ],
            self::AppointmentCancelled => [
                'subject' => 'Cancelled: {{appointment_title}} on {{appointment_date}}',
                'heading' => 'Hi {{first_name}},',
                'body' => "Your appointment on {{appointment_date}}, {{appointment_time}} ({{appointment_title}}) has been cancelled.\n\nReason: {{reason}}\n\nWe'll be in touch to arrange another time if needed.",
                'button_text' => null,
                'footer' => 'Reference: {{appointment_reference}}',
            ],
            self::StaffAppointmentReschedule => [
                'subject' => '{{client_name}} asked to reschedule {{appointment_reference}}',
                'heading' => 'Hi {{first_name}},',
                'body' => "{{client_name}} can't make {{appointment_title}} on {{appointment_date}}, {{appointment_time}} and asked for another time.\n\nTheir note: {{note}}\nPhone: {{client_phone}}\n\nPick a new time from the appointment page and they'll be told automatically.",
                'button_text' => 'Open the appointment',
                'footer' => null,
            ],
            self::InvoiceReminder => [
                'subject' => 'Reminder: invoice {{invoice_number}} {{when}}',
                'heading' => 'Hi {{first_name}},',
                'body' => "A friendly reminder that invoice {{invoice_number}} for {{for}} ({{amount}}) {{when}}.\n\nPay online in a minute, or by bank transfer from your Billing page.",
                'button_text' => 'Pay {{amount}}',
                'footer' => 'Already paid? Thank you. It can take a moment to show, and you can ignore this email.',
            ],
            self::CheckoutNudge => [
                'subject' => 'Still want {{item}}?',
                'heading' => 'Hi {{first_name}},',
                'body' => "You started booking {{item}} but didn't finish paying.\n\n{{detail}}",
                'button_text' => 'Finish booking',
                'footer' => "Changed your mind? No problem, you don't need to do anything.",
            ],
            self::ScholarshipSubmitted => [
                'subject' => 'We received your {{programme_title}} application',
                'heading' => 'Thanks for applying, {{first_name}}!',
                'body' => "Your application for {{programme_title}} is in. Your application number is {{application_reference}}.\n\nWe'll review every application after the deadline and let you know what happens next. You can check your status at any time from your dashboard.",
                'button_text' => 'View my application',
                'footer' => null,
            ],
            self::ScholarshipStatusChanged => [
                'subject' => 'Update on your {{programme_title}} application',
                'heading' => 'Hi {{first_name}},',
                'body' => "Your application for {{programme_title}} ({{application_reference}}) is now: {{status}}.\n\n{{message}}",
                'button_text' => 'View my application',
                'footer' => null,
            ],
            self::ScholarshipDraftReminder => [
                'subject' => 'Your {{programme_title}} application is not submitted yet',
                'heading' => "Don't miss the deadline, {{first_name}}",
                'body' => "You started an application for {{programme_title}} but haven't submitted it yet. Applications close {{deadline}}.\n\nYour answers are saved, so you can pick up where you left off.",
                'button_text' => 'Finish my application',
                'footer' => null,
            ],
            self::StaffBookRequest => [
                'subject' => 'Book request: {{book_title}} for {{customer_name}}',
                'heading' => 'Hi {{first_name}},',
                'body' => '{{customer_name}} asked to borrow {{book_title}} by {{book_author}}. Please set it aside at the front desk for them to collect.',
                'button_text' => 'Open library requests',
                'footer' => null,
            ],
            self::StaffMailRequest => [
                'subject' => 'Mail request: {{request}} for {{mailbox_number}}',
                'heading' => 'Hi {{first_name}},',
                'body' => "{{customer_name}} ({{business_name}}, mailbox {{mailbox_number}}) asked: {{request}}.\n\nItem: {{mail_kind}} from {{sender}}, received {{received_date}}.\nNote: {{request_note}}",
                'button_text' => 'Open mail requests',
                'footer' => null,
            ],
        };
    }
}
