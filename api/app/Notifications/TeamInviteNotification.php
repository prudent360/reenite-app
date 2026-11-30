<?php

namespace App\Notifications;

use App\Enums\EmailTemplateKey;
use App\Models\AccountMember;
use App\Models\User;
use App\Support\FrontendLinks;

/**
 * Invites someone to use a customer's account. They may not have an account of their own yet,
 * so it can be sent to an unsaved User holding only their email.
 */
class TeamInviteNotification extends TemplatedNotification
{
    public function __construct(public AccountMember $member, public string $token) {}

    public function template(): EmailTemplateKey
    {
        return EmailTemplateKey::TeamInvite;
    }

    /**
     * @return array<string, string>
     */
    protected function variables(User $notifiable): array
    {
        return [
            'owner_name' => $this->member->owner->name,
            'role' => AccountMember::roleLabel($this->member->role),
            'role_detail' => $this->member->role === AccountMember::MANAGER
                ? 'You can book, order, pay and message the team for them.'
                : 'You can see their orders, bookings, documents and invoices, but not change anything.',
            'expires_days' => (string) AccountMember::INVITE_DAYS,
        ];
    }

    protected function actionUrl(User $notifiable): string
    {
        return FrontendLinks::teamInvite($this->token);
    }
}
