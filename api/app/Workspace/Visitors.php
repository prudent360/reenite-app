<?php

namespace App\Workspace;

use App\Models\Location;
use App\Models\User;
use App\Models\Visitor;
use App\Notifications\VisitorArrivedNotification;
use Carbon\CarbonImmutable;
use Illuminate\Validation\ValidationException;

/**
 * Members registering guests, and the front desk signing them in and out.
 */
class Visitors
{
    /**
     * Rules for registering a guest, shared by members and the front desk.
     *
     * @return array<string, list<string>>
     */
    public static function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:120'],
            'phone' => ['nullable', 'string', 'max:40'],
            'purpose' => ['nullable', 'string', 'max:160'],
            'location_id' => ['nullable', 'integer', 'exists:locations,id'],
        ];
    }

    /**
     * @param  array{name: string, phone?: ?string, purpose?: ?string, location_id?: ?int, visit_date?: string}  $input
     */
    public function register(User $host, array $input, ?User $staff = null): Visitor
    {
        $today = CarbonImmutable::now((string) config('app.display_timezone'))->toDateString();
        $date = $input['visit_date'] ?? $today;
        if ($date < $today) {
            throw ValidationException::withMessages(['visit_date' => 'Choose today or a later date.']);
        }
        if ($date > CarbonImmutable::parse($today)->addDays(Visitor::MAX_DAYS_AHEAD)->toDateString()) {
            throw ValidationException::withMessages(['visit_date' => 'Visits can be registered up to '.Visitor::MAX_DAYS_AHEAD.' days ahead.']);
        }
        $expected = Visitor::query()->where('user_id', $host->id)->whereDate('visit_date', $date)->notCancelled()->count();
        if ($expected >= Visitor::MAX_PER_DAY) {
            throw ValidationException::withMessages(['name' => 'You can expect up to '.Visitor::MAX_PER_DAY.' visitors a day.']);
        }

        // One location is the norm; with more, the member picks, else the first open one.
        $locationId = $input['location_id'] ?? Location::active()->ordered()->value('id');

        return Visitor::create([
            'user_id' => $host->id,
            'location_id' => $locationId,
            'name' => trim($input['name']),
            'phone' => filled($input['phone'] ?? null) ? trim($input['phone']) : null,
            'purpose' => filled($input['purpose'] ?? null) ? trim($input['purpose']) : null,
            'visit_date' => $date,
            'created_by' => $staff?->id,
        ]);
    }

    /**
     * Signs the guest in at the desk and tells the member they're here.
     */
    public function signIn(Visitor $visitor, User $staff): Visitor
    {
        abort_if($visitor->cancelled_at !== null, 422, "{$visitor->host->name} cancelled this visit.");
        if ($visitor->arrived_at !== null) {
            abort(422, "{$visitor->name} was already signed in at ".$visitor->arrived_at->timezone((string) config('app.display_timezone'))->format('g:ia').'.');
        }
        $today = CarbonImmutable::now((string) config('app.display_timezone'))->toDateString();
        abort_unless($visitor->visit_date->toDateString() === $today, 422, "{$visitor->name} is expected on ".$visitor->visit_date->format('j M').', not today.');

        $visitor->update(['arrived_at' => now(), 'signed_in_by' => $staff->id]);
        $visitor->host->notify(new VisitorArrivedNotification($visitor->load('location')));

        return $visitor;
    }

    public function signOut(Visitor $visitor): Visitor
    {
        abort_if($visitor->arrived_at === null, 422, "{$visitor->name} hasn't been signed in.");
        abort_if($visitor->left_at !== null, 422, "{$visitor->name} has already left.");

        $visitor->update(['left_at' => now()]);

        return $visitor;
    }

    public function cancel(Visitor $visitor): Visitor
    {
        abort_if($visitor->arrived_at !== null, 422, "{$visitor->name} has already arrived.");
        abort_if($visitor->cancelled_at !== null, 422, 'This visit is already cancelled.');

        $visitor->update(['cancelled_at' => now()]);

        return $visitor;
    }
}
