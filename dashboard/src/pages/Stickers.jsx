import { useEffect, useState } from 'react';
import { Download, Volume2 } from 'lucide-react';
import { getStickers, stickerUrl } from '../lib/api.js';
import { Empty, ErrorState, Loading, PageHeader } from '../components/ui.jsx';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter } from '@/components/ui/card';

export default function Stickers() {
  const [stickers, setStickers] = useState(null);
  const [error, setError] = useState('');
  // Up to 50 cards, and browsers allow about 16 WebGL contexts: only the hovered card's button runs the effect.

  useEffect(() => {
    getStickers()
      .then((d) => setStickers(d.stickers))
      .catch((e) => setError(e.message));
  }, []);

  if (error) return <ErrorState>{error}</ErrorState>;
  if (!stickers) return <Loading />;

  return (
    <div>
      <PageHeader title='Recent Stickers' sub='Latest stickers the bot created. Older ones are dropped.' />
      {stickers.length === 0 ? (
        <Empty>No stickers yet.</Empty>
      ) : (
        <div className='grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5'>
          {stickers.map((s) => (
            <Card key={s._id} className='overflow-hidden'>
              <CardContent className='flex flex-col items-center gap-3 p-4'>
                <img
                  src={stickerUrl(s._id)}
                  alt='sticker'
                  loading='lazy'
                  className='size-32 rounded-md bg-s2 object-contain'
                />
                <div className='flex flex-wrap justify-center gap-1.5'>
                  <Badge>{s.cmd}</Badge>
                  {s.animated && <Badge variant='secondary'>animated</Badge>}
                  {s.audio && (
                    <Badge variant='secondary'>
                      <Volume2 className='size-3' /> sound
                    </Badge>
                  )}
                </div>
                <p className='text-center text-xs text-soft'>
                  {new Date(s.createdAt).toLocaleString()} · {(s.size / 1024).toFixed(0)} KB
                </p>
              </CardContent>
              <CardFooter className='p-4 pt-0'>
                <Button asChild variant='outline' size='sm' className='w-full'>
                      <a href={stickerUrl(s._id, true)} download>
                        <Download /> Download
                      </a>
                    </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
