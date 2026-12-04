import MaktabaLibrary from '@/components/changa/MaktabaLibrary';
import { maktabaHref, readMaktabaLocation } from '@/lib/maktabaLocation';

export default async function MaktabaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const location = readMaktabaLocation({
    get: (key) => {
      const value = params[key];
      return typeof value === 'string' ? value : null;
    },
  });
  return <MaktabaLibrary key={maktabaHref(location)} initialLocation={location} />;
}
