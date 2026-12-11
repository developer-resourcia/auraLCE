import { supabase } from './client';

export async function updatePublishedPracticeStatus(
  chapterId: string,
  status: 'Published' | 'Scheduled' | 'Draft' | 'Unpublished',
  scheduledDate?: string,
): Promise<{ success: boolean; error?: string }> {
  const updates: any = {
    status,
    published_date: status === 'Published' ? new Date().toISOString() : null,
    scheduled_date: status === 'Scheduled' && scheduledDate ? scheduledDate : null,
  };

  const { data: existing } = await supabase
    .from('Published_Practice')
    .select('id')
    .eq('chapter_id', chapterId)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase
      .from('Published_Practice')
      .update(updates)
      .eq('chapter_id', chapterId);
    if (error) return { success: false, error: error.message };
  } else {
    const { error } = await supabase
      .from('Published_Practice')
      .insert({ chapter_id: chapterId, ...updates });
    if (error) return { success: false, error: error.message };
  }
  return { success: true };
}
