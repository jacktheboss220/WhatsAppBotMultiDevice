// In-app replacement for window.confirm: `if (await confirmDialog('…'))`. <ConfirmHost/> is mounted once in App.
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';

let show = null;
export const confirmDialog = (message) =>
  new Promise((resolve) => (show ? show({ message, resolve }) : resolve(false)));

export function ConfirmHost() {
  const [ask, setAsk] = useState(null);
  useEffect(() => {
    show = setAsk;
    return () => (show = null);
  }, []);

  const answer = (ok) => {
    ask.resolve(ok);
    setAsk(null);
  };

  return (
    <Dialog open={!!ask} onOpenChange={(o) => !o && answer(false)}>
      {ask && (
        <DialogContent centered className='max-w-[400px] p-5'>
          <DialogTitle className='text-base font-semibold'>{ask.message}</DialogTitle>
          <div className='mt-5 flex justify-end gap-2'>
            <Button variant='outline' autoFocus onClick={() => answer(false)}>
              Keep
            </Button>
            <Button variant='destructive' onClick={() => answer(true)}>
              Confirm
            </Button>
          </div>
        </DialogContent>
      )}
    </Dialog>
  );
}
