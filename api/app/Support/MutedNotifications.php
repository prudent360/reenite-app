<?php

namespace App\Support;

use App\Models\User;

/**
 * Lets staff do something on a customer's behalf without the customer being messaged about it, e.g.
 * logging a visit that already happened. Only notifications to the muted people are dropped (by the
 * NotificationSending listener in AppServiceProvider); staff alerts still go out.
 */
class MutedNotifications
{
    /**
     * @var list<int>
     */
    private array $userIds = [];

    /**
     * @template TResult
     *
     * @param  callable(): TResult  $callback
     * @return TResult
     */
    public function for(User $user, callable $callback): mixed
    {
        $this->userIds[] = $user->id;

        try {
            return $callback();
        } finally {
            $index = array_search($user->id, $this->userIds, true);
            if ($index !== false) {
                array_splice($this->userIds, $index, 1);
            }
        }
    }

    public function covers(object $notifiable): bool
    {
        return $notifiable instanceof User && in_array($notifiable->id, $this->userIds, true);
    }
}
