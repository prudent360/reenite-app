<?php

namespace App\Listeners;

use App\Events\InvoicePaid;
use App\Payments\ReferralProgram;

class RewardReferrer
{
    public function __construct(private ReferralProgram $referrals) {}

    public function handle(InvoicePaid $event): void
    {
        $this->referrals->rewardIfDue($event->invoice);
    }
}
