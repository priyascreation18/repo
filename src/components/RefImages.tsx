import { REF_BUCKET, supabase } from '../lib/supabase';
import { unwrap, useLive } from '../lib/useLive';

/** Reference images are private, so they are shown through short-lived signed links. */
export default function RefImages({ paths }: { paths: string[] }) {
  const { data, error } = useLive(async () =>
    paths.length ? unwrap(await supabase.storage.from(REF_BUCKET).createSignedUrls(paths, 3600)) : [], [paths.join()]);
  if (error) return <p className="text-sm text-red-200">Images could not be loaded.</p>;
  return (
    <div className="mt-3 flex flex-wrap gap-3">
      {data?.map((x, i) => x.signedUrl && (
        <a key={x.path} href={x.signedUrl} target="_blank" rel="noreferrer">
          <img src={x.signedUrl} alt={`Reference ${i + 1}`} className="h-24 w-24 rounded-lg object-cover" />
        </a>
      ))}
    </div>
  );
}
