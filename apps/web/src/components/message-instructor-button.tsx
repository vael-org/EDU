'use client';
import { Loader2, MessageCircle } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import type { ConversationDto } from '@edu/shared';
import { Button, type ButtonProps } from '@/components/ui/button';
import { ClientApiError, clientApi } from '@/lib/client-api';
import { useT } from './i18n-provider';

/** Opens (or reuses) the private chat; the API allows it only after a paid enrollment. */
export function MessageButton({ instructorId, learnerId, label, ...props }: { instructorId?: string; learnerId?: string; label?: string } & ButtonProps) {
  const t = useT();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      {...props}
      disabled={busy || props.disabled}
      onClick={async () => {
        setBusy(true);
        try {
          const c = await clientApi<ConversationDto>('/chats', { method: 'POST', json: instructorId ? { instructorId } : { learnerId } });
          router.push(`/messages?c=${c.id}`);
        } catch (e) {
          toast.error(t(`errors.${e instanceof ClientApiError ? e.code : 'INTERNAL_ERROR'}`));
          setBusy(false);
        }
      }}
    >
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <MessageCircle className="h-4 w-4" />} {label ?? t('chat.messageInstructor')}
    </Button>
  );
}
