import type { ChapterDetail, SketchGallery, StorySummary } from '../types/novel';

export declare const SITE_NAME: string;
export declare const HOME_TITLE: string;
export declare const HOME_DESCRIPTION: string;
export declare const SKETCH_GROUP_LABELS: Record<string, string>;

export declare function storyPath(slug: string): string;
export declare function sketchPath(slug: string): string;
export declare function chapterPath(slug: string, number: number): string;

export declare function clip(text: string | null | undefined, max?: number): string;

export declare function storyTitle(story: Pick<StorySummary, 'title' | 'author'>): string;
export declare function storyDescription(story: Pick<StorySummary, 'title' | 'subtitle' | 'synopsis'>): string;
export declare function chapterTitle(chapter: Pick<ChapterDetail, 'title' | 'storyTitle'>): string;
export declare function chapterDescription(
  chapter: Pick<ChapterDetail, 'title' | 'storyTitle' | 'summary' | 'paragraphs'>
): string;
export declare function sketchTitle(storyName: string): string;
export declare function sketchDescription(storyName: string, gallery: SketchGallery): string;
