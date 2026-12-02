<?php

namespace App\Enums;

/**
 * Where a scholarship application is. Applicants write a draft, submit it, and staff move it on.
 */
enum ScholarshipStatus: string
{
    case Draft = 'draft';
    case Submitted = 'submitted';
    case Shortlisted = 'shortlisted';
    case Interview = 'interview';
    case Accepted = 'accepted';
    case Waitlisted = 'waitlisted';
    case NotSelected = 'not_selected';

    public function label(): string
    {
        return match ($this) {
            self::Draft => 'Draft',
            self::Submitted => 'Submitted',
            self::Shortlisted => 'Shortlisted',
            self::Interview => 'Interview',
            self::Accepted => 'Accepted',
            self::Waitlisted => 'Waitlisted',
            self::NotSelected => 'Not selected',
        };
    }

    /**
     * What the applicant is told when their application moves here, unless staff write their own.
     */
    public function defaultMessage(): string
    {
        return match ($this) {
            self::Draft => '',
            self::Submitted => "We've received your application and will review it soon.",
            self::Shortlisted => "Good news: you've been shortlisted. We'll be in touch with the next steps.",
            self::Interview => "We'd like to invite you to an interview. We'll contact you with the date and time.",
            self::Accepted => "Congratulations! You've been accepted. We'll send you everything you need to get started.",
            self::Waitlisted => "You're on our waiting list. If a place opens up, we'll let you know straight away.",
            self::NotSelected => "Thank you for applying. We had many strong applications and couldn't offer you a place this time. We hope you'll apply again.",
        };
    }

    /**
     * Statuses staff can move a submitted application to.
     *
     * @return list<self>
     */
    public static function reviewStatuses(): array
    {
        return [self::Submitted, self::Shortlisted, self::Interview, self::Accepted, self::Waitlisted, self::NotSelected];
    }

    /**
     * @return list<string>
     */
    public static function values(): array
    {
        return array_map(fn (self $status) => $status->value, self::cases());
    }
}
