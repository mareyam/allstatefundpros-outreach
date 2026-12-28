'use client';

const variants: Record<string, string> = {
  default: 'bg-secondary text-secondary-foreground',
  success: 'bg-green-100 text-green-800',
  warning: 'bg-yellow-100 text-yellow-800',
  destructive: 'bg-red-100 text-red-800',
  primary: 'bg-blue-100 text-blue-800',
  muted: 'bg-gray-100 text-gray-600',
};

interface BadgeProps {
  children: React.ReactNode;
  variant?: keyof typeof variants;
}

export default function Badge({ children, variant = 'default' }: BadgeProps) {
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${variants[variant]}`}>
      {children}
    </span>
  );
}
