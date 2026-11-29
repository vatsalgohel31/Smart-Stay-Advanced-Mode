import { z } from 'zod';

export const registerResidentSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters'),
  flatNumber: z.string().trim().min(2, 'Flat number is required'),
  phone: z.string().trim().min(10, 'Enter a valid 10-digit phone number'),
});

export const residentSendOtpSchema = z.object({
  flatNumber: z.string().trim().min(2, 'Flat number is required'),
  phone: z.string().trim().min(10, 'Enter a valid 10-digit phone number'),
});

export const residentVerifyOtpSchema = z.object({
  flatNumber: z.string().trim().min(2, 'Flat number is required'),
  phone: z.string().trim().min(10, 'Enter a valid 10-digit phone number'),
  otp: z.string().trim().regex(/^\d{6}$/, 'OTP must be 6 digits'),
});

export const adminLoginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(4, 'Password is required'),
});

export const guardLoginSchema = z.object({
  guardId: z.string().trim().min(2, 'Guard ID is required'),
  pin: z.string().trim().regex(/^\d{4,6}$/, 'PIN must be 4-6 digits'),
});

export const verifyCodeSchema = z.object({
  code: z.string().trim().regex(/^\d{6}$/, 'Enter a valid 6-digit pass code'),
});

export const walkinRequestSchema = z.object({
  guestName: z.string().trim().min(2, 'Guest name is required'),
  guestPhone: z.string().trim().min(10, 'Valid 10-digit phone is required'),
  flatNumber: z.string().trim().min(2, 'Flat number is required'),
  purpose: z.string().trim().min(2, 'Purpose of visit is required'),
});

export const preapproveGuestSchema = z.object({
  guestName: z.string().trim().min(2, 'Guest name is required'),
  guestPhone: z.string().trim().optional().default(''),
  purpose: z.string().trim().min(2, 'Purpose of visit is required'),
});

export const visitorDecisionSchema = z.object({
  status: z.enum(['approved', 'denied']),
});

export const guardStatusUpdateSchema = z.object({
  status: z.enum(['inside', 'exited']),
});

export const createMessageSchema = z.object({
  body: z.string().trim().min(2, 'Message cannot be empty').max(500, 'Message too long'),
});

export const votePollSchema = z.object({
  optionId: z.string().trim().min(1, 'Select a poll option'),
});

export const createComplaintSchema = z.object({
  category: z.enum(['water', 'electricity', 'lift', 'parking', 'cleaning', 'security', 'other']),
  title: z.string().trim().min(3, 'Complaint subject must be at least 3 characters'),
  description: z.string().trim().min(5, 'Describe the issue in detail'),
});

export const complaintStatusSchema = z.object({
  status: z.enum(['open', 'resolved']),
});

export const registrationDecisionSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
});

export const flatSchema = z.object({
  flatNumber: z.string().trim().min(2, 'Flat number is required'),
  wing: z.string().trim().max(10).default(''),
  floor: z.coerce.number().int().min(0).max(100).default(1),
});

export const residentManageSchema = z.object({
  fullName: z.string().trim().min(2, 'Resident name is required'),
  flatNumber: z.string().trim().min(2, 'Flat number is required'),
  phone: z.string().trim().min(10, 'Valid 10-digit phone is required'),
  isApproved: z.boolean().optional().default(true),
});

export const createNoticeSchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters'),
  body: z.string().trim().min(5, 'Notice body must be at least 5 characters'),
});

export const createPollSchema = z.object({
  question: z.string().trim().min(5, 'Question must be at least 5 characters'),
  options: z.array(z.string().trim().min(1)).min(2, 'Provide at least 2 options'),
});

export const adminSettingsSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  currentPassword: z.string().min(4, 'Current password is required'),
  newPassword: z.string().min(6, 'New password must be at least 6 characters').optional().or(z.literal('')),
});
