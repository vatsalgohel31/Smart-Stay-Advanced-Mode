import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { io, type Socket } from 'socket.io-client';
import { sendBrowserNotification } from './notifications';
import { useAppStore } from '../store/useAppStore';
import type {
  ComplaintRecord,
  NoticeRecord,
  RegistrationRequestRecord,
  VisitorRecord,
} from '../types/api';

const SOCKET_URL =
  (import.meta.env.VITE_SOCKET_URL as string | undefined)?.replace(/\/$/, '') || undefined;

export function useRealtimeSocket() {
  const user = useAppStore((s) => s.user);
  const pushToast = useAppStore((s) => s.pushToast);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!user) return;

    const socket: Socket = io(SOCKET_URL ?? window.location.origin, {
      withCredentials: true,
      transports: ['websocket', 'polling'],
    });

    const invalidateVisitors = () => {
      void queryClient.invalidateQueries({ queryKey: ['guard', 'visitors'] });
      void queryClient.invalidateQueries({ queryKey: ['resident', 'visitors'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
    };

    const invalidateCommunity = () => {
      void queryClient.invalidateQueries({ queryKey: ['resident', 'community'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'community'] });
    };

    const invalidatePolls = () => {
      void queryClient.invalidateQueries({ queryKey: ['resident', 'polls'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'polls'] });
    };

    const invalidateComplaints = () => {
      void queryClient.invalidateQueries({ queryKey: ['resident', 'complaints'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'complaints'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
    };

    socket.on('visitor:request', (visitor: VisitorRecord) => {
      invalidateVisitors();
      if (user.role === 'resident' && visitor.flatId === user.flatId) {
        pushToast({
          kind: 'info',
          title: `Gate Request: ${visitor.guestName}`,
          message: `${visitor.purpose} — waiting at the gate`,
        });
        sendBrowserNotification(
          `Visitor at Gate for ${visitor.flatNumber}`,
          `${visitor.guestName} (${visitor.purpose}) is requesting entry.`,
          `visitor-${visitor.id}`
        );
      }
    });

    socket.on('visitor:updated', (visitor: VisitorRecord) => {
      invalidateVisitors();
      if (user.role === 'guard' && (visitor.status === 'approved' || visitor.status === 'denied')) {
        pushToast({
          kind: visitor.status === 'approved' ? 'success' : 'error',
          title: `${visitor.guestName} (${visitor.flatNumber}) ${visitor.status}`,
          message:
            visitor.status === 'approved'
              ? 'Ready to mark entry at the gate.'
              : 'Resident denied entry request.',
        });
      }
    });

    socket.on('notice:created', (notice: NoticeRecord) => {
      invalidateCommunity();
      if (user.role === 'resident') {
        pushToast({
          kind: 'info',
          title: 'New Society Notice',
          message: notice.title,
        });
      }
    });

    socket.on('notice:deleted', invalidateCommunity);
    socket.on('message:created', invalidateCommunity);
    socket.on('message:deleted', invalidateCommunity);
    socket.on('poll:created', invalidatePolls);
    socket.on('poll:voted', invalidatePolls);
    socket.on('poll:closed', invalidatePolls);

    socket.on('complaint:created', (complaint: ComplaintRecord) => {
      invalidateComplaints();
      if (user.role === 'admin') {
        pushToast({
          kind: 'info',
          title: `New Complaint (${complaint.flatNumber})`,
          message: complaint.title,
        });
      }
    });

    socket.on('complaint:updated', (complaint: ComplaintRecord) => {
      invalidateComplaints();
      if (user.role === 'resident' && complaint.flatId === user.flatId) {
        pushToast({
          kind: complaint.status === 'resolved' ? 'success' : 'info',
          title: `Complaint ${complaint.status}`,
          message: complaint.title,
        });
      }
    });

    socket.on('registration:updated', (reg: RegistrationRequestRecord) => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'registrations'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'residents'] });
      if (user.role === 'admin' && reg.status === 'pending') {
        pushToast({
          kind: 'info',
          title: 'New Resident Registration',
          message: `${reg.fullName} (${reg.flatNumber}) awaiting approval`,
        });
      }
    });

    return () => {
      socket.disconnect();
    };
  }, [user, queryClient, pushToast]);
}
