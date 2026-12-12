import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { copyText } from '@/lib/utils';
import { cn } from '@/lib/utils';

interface CopyButtonProps {
  value: string;
  /** 复制成功时的提示文案 */
  label?: string;
  variant?: 'default' | 'outline' | 'ghost' | 'secondary';
  size?: 'default' | 'sm' | 'icon-sm';
  className?: string;
  children?: React.ReactNode;
}

/** 一键复制：成功后就地变成对勾，同时弹 toast，避免「点了没反应」 */
export function CopyButton({
  value,
  label = '已复制',
  variant = 'outline',
  size = 'sm',
  className,
  children,
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    const ok = await copyText(value);
    if (!ok) {
      toast.error('复制失败，请手动选中复制');
      return;
    }
    setCopied(true);
    toast.success(label);
    setTimeout(() => setCopied(false), 1600);
  }

  return (
    <Button type="button" variant={variant} size={size} onClick={handleCopy} className={cn(className)}>
      {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
      {children ?? (copied ? '已复制' : '复制')}
    </Button>
  );
}
