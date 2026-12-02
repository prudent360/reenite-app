<?php

namespace App\Enums;

enum Role: string
{
    case Customer = 'customer';
    case SuperAdmin = 'super_admin';
    case OperationsManager = 'operations_manager';
    case FilingOfficer = 'filing_officer';
    case FrontDesk = 'front_desk';
    case Finance = 'finance';

    public function label(): string
    {
        return match ($this) {
            self::Customer => 'Customer',
            self::SuperAdmin => 'Super Admin',
            self::OperationsManager => 'Operations Manager',
            self::FilingOfficer => 'Filing Officer',
            self::FrontDesk => 'Front Desk',
            self::Finance => 'Finance',
        };
    }

    public function isStaff(): bool
    {
        return $this !== self::Customer;
    }

    /**
     * Permissions granted to each role. Super Admin bypasses checks via Gate::before.
     *
     * @return list<string>
     */
    public function permissions(): array
    {
        return match ($this) {
            self::Customer, self::SuperAdmin => [],
            self::OperationsManager => [
                'services.manage', 'orders.view_all', 'orders.manage', 'orders.assign',
                'workspace.manage', 'bookings.manage', 'customers.view', 'customers.create', 'customers.impersonate', 'customers.manage',
                'invoices.manage', 'payments.view', 'reports.view', 'content.manage', 'documents.manage',
                'coupons.manage', 'mail.manage', 'compliance.manage', 'consultations.manage', 'appointments.manage', 'scholarships.manage',
            ],
            self::FilingOfficer => ['orders.view_assigned', 'customers.view', 'customers.impersonate', 'compliance.manage', 'consultations.view_assigned', 'appointments.manage'],
            self::FrontDesk => [
                'bookings.manage', 'bookings.checkin', 'customers.view', 'customers.create', 'customers.impersonate', 'mail.manage', 'appointments.manage',
                // Takes payments at the desk: sees payments, approves transfers, records and voids invoices. Refunds stay with Finance.
                'payments.view', 'payments.verify', 'invoices.manage',
            ],
            self::Finance => [
                'payments.view', 'payments.verify', 'refunds.process', 'invoices.manage', 'reports.view', 'customers.view', 'customers.impersonate',
                'coupons.manage',
            ],
        };
    }

    /**
     * @return list<string>
     */
    public static function allPermissions(): array
    {
        return [
            'settings.manage', 'staff.manage',
            'services.manage', 'content.manage',
            'orders.view_all', 'orders.view_assigned', 'orders.manage', 'orders.assign',
            'workspace.manage', 'bookings.manage', 'bookings.checkin',
            'payments.view', 'payments.verify', 'refunds.process', 'invoices.manage', 'coupons.manage',
            'mail.manage', 'compliance.manage', 'consultations.manage', 'consultations.view_assigned', 'appointments.manage', 'customers.view', 'customers.create', 'customers.impersonate', 'customers.manage',
            'reports.view', 'documents.manage', 'audit.view', 'scholarships.manage',
        ];
    }

    /**
     * Permissions a Super Admin can switch on or off for each role from the Staff & Roles page.
     * The lists in permissions() are only the starting point for these: once set, the seeder keeps
     * whatever the admin chose.
     *
     * @return array<string, string> permission => what it lets staff do
     */
    public static function adjustablePermissions(): array
    {
        return [
            'customers.create' => 'Add customers',
            'customers.impersonate' => 'Sign in as customers',
        ];
    }

    /**
     * @return list<self>
     */
    public static function staffRoles(): array
    {
        return array_values(array_filter(self::cases(), fn (self $role) => $role->isStaff()));
    }
}
