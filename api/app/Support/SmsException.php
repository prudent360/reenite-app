<?php

namespace App\Support;

use RuntimeException;

/**
 * BulkSMS Nigeria refused a message, or the number can't receive one. The message is safe to show staff.
 */
class SmsException extends RuntimeException {}
