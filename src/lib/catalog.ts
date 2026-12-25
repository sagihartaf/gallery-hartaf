import { getImage } from 'astro:assets';
import { categories, categoryLabel, type CategoryId } from './categories';
import { sculptureFor, type SculptureStand } from './sculptures';
import { seriesLabel, seriesList, type SeriesId } from './series';
import { getByCategory, getWorks, workPath, workPriceLabel, type Work } from './works';

export type CatalogWork = {
  id: string;
  title: string;
  medium: string;
  size: string;
  category: CategoryId;
  series: SeriesId;
  collection: string;
  collectionTitle: string;
  href: string;
  src: string;
  full: string;
  width: number;
  height: number;
  price: string | null;
  sold: boolean;
  model: string | null;
  stand: 'wall' | SculptureStand;
  heightCm: number | null;
};

export type CatalogCollection = {
  id: string;
  title: string;
  href: string;
  kind: 'series' | 'category';
  count: number;
  cover: string;
  works: CatalogWork[];
};

async function imageSrc(work: Work, width: number) {
  const rendered = await getImage({ src: work.data.image, width, format: 'jpg' });
  return rendered.src;
}

export async function toCatalogWork(work: Work): Promise<CatalogWork> {
  const collection =
    work.data.category === 'paintings' ? work.data.series : work.data.category;
  const collectionTitle =
    work.data.category === 'paintings'
      ? seriesLabel(work.data.series)
      : categoryLabel(work.data.category);
  const sculpture = sculptureFor(work.id);
  return {
    id: work.id,
    title: work.data.title,
    medium: work.data.medium,
    size: work.data.size,
    category: work.data.category,
    series: work.data.series,
    collection,
    collectionTitle,
    href: workPath(work),
    src: await imageSrc(work, 720),
    full: await imageSrc(work, 1600),
    width: work.data.image.width,
    height: work.data.image.height,
    price: workPriceLabel(work),
    sold: Boolean(work.data.sold),
    model: sculpture?.model ?? null,
    stand: sculpture?.stand ?? 'wall',
    heightCm: sculpture?.heightCm ?? null,
  };
}

export async function getCatalogWorks() {
  const works = await getWorks();
  return Promise.all(works.map(toCatalogWork));
}

export async function getCatalogCollections(): Promise<CatalogCollection[]> {
  const paintings = await getByCategory('paintings');
  const collections: CatalogCollection[] = [];

  for (const series of seriesList) {
    const works = paintings.filter((work) => work.data.series === series.id);
    if (works.length === 0) continue;
    const catalog = await Promise.all(works.map(toCatalogWork));
    collections.push({
      id: series.id,
      title: series.label,
      href: `/paintings/series/${series.id}`,
      kind: 'series',
      count: catalog.length,
      cover: catalog[0]?.src ?? '',
      works: catalog,
    });
  }

  for (const category of categories) {
    if (category.id === 'paintings') continue;
    const works = await getByCategory(category.id);
    if (works.length === 0) continue;
    const catalog = await Promise.all(works.map(toCatalogWork));
    collections.push({
      id: category.id,
      title: category.label,
      href: category.path,
      kind: 'category',
      count: catalog.length,
      cover: catalog[0]?.src ?? '',
      works: catalog,
    });
  }

  return collections;
}

export function collectionCountLabel(count: number, noun = 'work') {
  const word = count === 1 ? noun : `${noun}s`;
  return `${count} ${word}`;
}
