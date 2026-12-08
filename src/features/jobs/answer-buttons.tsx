import { randomUUID } from 'node:crypto';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { answerAction } from './actions';
import { answers, answerWords } from './domain';

/**
 * How did it go? (WI-161, the owner's decision 3): three buttons, as Practice asks after a
 * problem. One press records the interview's result, moves the stage and sets the next step;
 * the answer and its Undo show in the `answer` outlet, outside the round that changes.
 */
export function AnswerButtons({
  roundId,
  title,
  primary = false,
}: {
  roundId: string;
  title: string;
  /** True when Through is the page's one filled primary. */
  primary?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label={`How did ${title} go?`}
      className="flex flex-wrap items-center gap-2"
    >
      {answers.map((a) => (
        <ActionForm
          key={a}
          action={answerAction}
          label={`${title}: ${answerWords[a]}`}
          broadcast="answer"
          className="[&_fieldset]:contents"
        >
          <input type="hidden" name="id" value={roundId} />
          <input type="hidden" name="requestId" value={randomUUID()} />
          <input type="hidden" name="answer" value={a} />
          <Button
            variant={a === 'THROUGH' && primary ? 'primary' : 'secondary'}
            size="small"
            className="phone:min-h-11"
          >
            {answerWords[a]}
          </Button>
        </ActionForm>
      ))}
    </div>
  );
}
