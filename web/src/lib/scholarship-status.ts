import type { ScholarshipStatus } from "./types";

type Tone = "neutral" | "brand" | "success" | "warning" | "danger" | "info" | "navy";

/**
 * Each application status: its label, badge colour, and what the applicant is told when staff
 * move them there without writing their own message (the API sends the same wording).
 */
export const STATUS_STYLES: Record<ScholarshipStatus, { label: string; tone: Tone; message: string }> = {
  draft: { label: "Draft", tone: "neutral", message: "" },
  submitted: { label: "Submitted", tone: "info", message: "We've received your application and will review it soon." },
  shortlisted: { label: "Shortlisted", tone: "brand", message: "Good news: you've been shortlisted. We'll be in touch with the next steps." },
  interview: { label: "Interview", tone: "navy", message: "We'd like to invite you to an interview. We'll contact you with the date and time." },
  accepted: { label: "Accepted", tone: "success", message: "Congratulations! You've been accepted. We'll send you everything you need to get started." },
  waitlisted: { label: "Waitlisted", tone: "warning", message: "You're on our waiting list. If a place opens up, we'll let you know straight away." },
  not_selected: {
    label: "Not selected",
    tone: "danger",
    message: "Thank you for applying. We had many strong applications and couldn't offer you a place this time. We hope you'll apply again.",
  },
};

/** Statuses staff can move a submitted application to, in pipeline order. */
export const REVIEW_STATUSES: ScholarshipStatus[] = ["submitted", "shortlisted", "interview", "accepted", "waitlisted", "not_selected"];
