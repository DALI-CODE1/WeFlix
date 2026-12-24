import type { ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'

interface WizardFrameProps {
  roleLabel: string
  step: number
  totalSteps: number
  title: string
  description: string
  onBack: () => void
  backDisabled?: boolean
  children: ReactNode
}

export function WizardFrame({
  roleLabel,
  step,
  totalSteps,
  title,
  description,
  onBack,
  backDisabled = false,
  children,
}: WizardFrameProps) {
  const progressValue = Math.round((step / totalSteps) * 100)

  return (
    <div className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center gap-4 py-4 sm:py-8">
      <div className="flex items-center justify-between gap-3">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={backDisabled}
          onClick={onBack}
          className="min-h-11 gap-1.5 rounded-full px-3 text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Back
        </Button>

        <div className="flex items-center gap-2">
          <Badge
            variant="outline"
            className="border-white/15 bg-white/5 text-xs font-medium text-muted-foreground"
          >
            {roleLabel}
          </Badge>
          <span className="font-mono text-xs font-medium text-foreground/85">
            Step {step} of {totalSteps}
          </span>
        </div>
      </div>

      <Progress
        value={progressValue}
        aria-label={`${roleLabel} setup progress`}
        className="h-1.5 bg-white/10"
      />

      <Card className="border-white/10 bg-card/90 shadow-2xl shadow-black/45 backdrop-blur-xl">
        <CardHeader className="pb-2">
          <CardTitle className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            {title}
          </CardTitle>
          <CardDescription className="text-sm">{description}</CardDescription>
        </CardHeader>

        <CardContent className="pt-2">{children}</CardContent>
      </Card>
    </div>
  )
}
