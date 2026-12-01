<?php

namespace App\Http\Controllers\Api\V1\Admin\Finance;

use App\Enums\InvoiceStatus;
use App\Http\Controllers\Controller;
use App\Http\Resources\InvoiceResource;
use App\Models\Invoice;
use App\Models\User;
use App\Payments\InvoiceService;
use App\Payments\PaymentService;
use App\Uploads\UploadLimit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;

class InvoiceController extends Controller
{
    public function __construct(private InvoiceService $invoices, private PaymentService $payments) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        $request->validate([
            'status' => ['nullable', Rule::enum(InvoiceStatus::class)],
            'search' => ['nullable', 'string', 'max:100'],
        ]);

        $invoices = Invoice::query()
            ->with('user')
            ->when($request->filled('status'), fn ($query) => $query->where('status', $request->string('status')))
            ->when($request->filled('search'), function ($query) use ($request) {
                $term = '%'.$request->string('search').'%';
                $query->where(fn ($q) => $q->where('number', 'like', $term)
                    ->orWhereHas('user', fn ($user) => $user->where('name', 'like', $term)->orWhere('email', 'like', $term)));
            })
            ->latest('id')
            ->paginate(25);

        return InvoiceResource::collection($invoices);
    }

    /**
     * Raises an invoice for a customer. Line amounts arrive in kobo.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'customer_id' => ['required', 'integer', Rule::exists('users', 'id')->where('type', User::TYPE_CUSTOMER)],
            'items' => ['required', 'array', 'min:1', 'max:30'],
            'items.*.description' => ['required', 'string', 'max:255'],
            'items.*.quantity' => ['required', 'integer', 'min:1', 'max:1000'],
            'items.*.unit_amount' => ['required', 'integer', 'min:1', 'max:10000000000'],
            'items.*.service_id' => ['nullable', 'integer'],
            'due_at' => ['nullable', 'date', 'after_or_equal:today'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'notify' => ['boolean'],
        ], [], [
            'items.*.description' => 'description',
            'items.*.quantity' => 'quantity',
            'items.*.unit_amount' => 'price',
        ]);

        $invoice = $this->invoices->create(
            User::findOrFail($validated['customer_id']),
            $validated['items'],
            $validated['due_at'] ?? null,
            $validated['notes'] ?? null,
            $request->user(),
            $validated['notify'] ?? true,
        );

        return (new InvoiceResource($invoice->load(['items', 'user', 'payments', 'creator'])))->response()->setStatusCode(Response::HTTP_CREATED);
    }

    public function show(Invoice $invoice): InvoiceResource
    {
        return new InvoiceResource($invoice->load(['items', 'user', 'creator', 'payments.refunds']));
    }

    /**
     * Records money staff have received for an invoice (transfer, cash or POS). Receipt optional.
     */
    public function recordPayment(Request $request, Invoice $invoice): InvoiceResource
    {
        $validated = $request->validate([
            'method' => ['required', Rule::in(['bank_transfer', 'cash', 'pos'])],
            'note' => ['nullable', 'string', 'max:255'],
            'sender_name' => ['nullable', 'string', 'max:150'],
            'transferred_on' => ['nullable', 'date', 'before_or_equal:today', 'after:-60 days'],
            'proof' => ['nullable', 'file', 'mimes:jpg,jpeg,png,webp,pdf', UploadLimit::rule()],
        ], [
            'method.required' => 'Choose how the money was paid.',
            'proof.mimes' => 'Upload a photo (JPG, PNG, WebP) or PDF of the receipt.',
            'proof.max' => UploadLimit::message('The file'),
        ]);
        $this->payments->recordReceivedPayment($invoice, $request->user(), $validated['method'], $validated['note'] ?? null, $request->file('proof'), $validated['sender_name'] ?? null, $validated['transferred_on'] ?? null);

        return $this->show($invoice->refresh());
    }

    public function void(Invoice $invoice): InvoiceResource
    {
        return new InvoiceResource($this->invoices->void($invoice)->load(['items', 'user', 'creator', 'payments']));
    }
}
