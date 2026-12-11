import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { EditOwnPost } from '@/components/EditOwnPost';
import { DeleteOwnPost } from '@/components/DeleteOwnPost';
import type { Post } from '@/components/PostCard';
import { POST_LIST_COLUMNS } from '@/lib/post-access';

function postLabel(post: Post) {
  if (post.module === 'vehicle') return [post.from_place, post.to_place].filter(Boolean).join(' → ') || post.title || 'వాహన ప్రకటన';
  return post.title || post.skill || post.location || 'ప్రకటన';
}

/** The user's own posts and service, each with add, edit and delete in one place. */
export function DashboardMyItems({ userId }: { userId: string }) {
  const qc = useQueryClient();
  const [removingService, setRemovingService] = useState(false);

  const posts = useQuery({
    queryKey: ['my-posts', userId],
    queryFn: async () => {
      const { data, error } = await supabase.from('posts').select(POST_LIST_COLUMNS).eq('user_id', userId).order('created_at', { ascending: false }).limit(50);
      if (error) throw error;
      return (data ?? []) as Post[];
    },
  });

  const service = useQuery({
    queryKey: ['my-service', userId],
    queryFn: async () => {
      const { data, error } = await supabase.from('service_profiles').select('service,town,published').eq('user_id', userId).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const removeService = async () => {
    if (removingService || !window.confirm('మీ సర్వీస్ తీసేయాలా?')) return;
    setRemovingService(true);
    const removed = await supabase.from('service_profiles').delete().eq('user_id', userId);
    // Past customer chats still point to the service; then it is hidden instead of deleted.
    const result = removed.error?.code === '23503'
      ? await supabase.from('service_profiles').update({ published: false }).eq('user_id', userId)
      : removed;
    setRemovingService(false);
    if (result.error) { toast.error('సర్వీస్ తీసేయలేకపోయాం'); return; }
    toast.success(removed.error ? 'సర్వీస్ అందరికీ కనిపించకుండా దాచాం' : 'సర్వీస్ తీసేశాం');
    await qc.invalidateQueries({ queryKey: ['my-service', userId] });
  };

  return (
    <section data-subscription-exempt className="flex flex-col gap-4 border-y py-4" aria-labelledby="my-items-title">
      <h2 id="my-items-title" className="text-xl font-bold">నా ప్రకటనలు & సర్వీస్</h2>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-semibold">నా ప్రకటనలు ({posts.data?.length ?? 0})</h3>
          <Button asChild size="sm"><Link to="/post/new"><Plus aria-hidden="true" />కొత్తది</Link></Button>
        </div>
        {posts.isPending ? <p role="status">వస్తున్నాయి…</p> : posts.isError ? <p role="alert">ప్రకటనలు రాలేదు</p> : !posts.data.length ? (
          <p className="text-sm text-muted-foreground">ఇంకా ప్రకటన లేదు. పైన + నొక్కి వేయండి.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {posts.data.map(post => (
              <li key={post.id} className="flex flex-col gap-2 rounded-lg border p-2">
                <p className="break-words font-semibold" translate="no">{postLabel(post)}</p>
                <p className="text-xs text-muted-foreground">{post.status === 'active' ? 'అందరికీ కనిపిస్తోంది' : post.status === 'pending' ? 'పరిశీలనలో ఉంది' : 'ఆపివేయబడింది'}</p>
                <div className="flex flex-wrap gap-2"><EditOwnPost post={post} /><DeleteOwnPost id={post.id} owner={post.user_id} /></div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="font-semibold">నా సర్వీస్</h3>
        {service.isPending ? <p role="status">వస్తోంది…</p> : service.data ? (
          <div className="flex flex-col gap-2 rounded-lg border p-2">
            <p className="break-words font-semibold" translate="no">{service.data.service} · {service.data.town}</p>
            {!service.data.published && <p className="text-xs text-muted-foreground">దాచబడింది</p>}
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline" className="min-h-11"><Link to="/service-profile"><Pencil aria-hidden="true" />మార్చండి</Link></Button>
              <Button variant="destructive" className="min-h-11" disabled={removingService} onClick={() => void removeService()}><Trash2 aria-hidden="true" />తీసేయండి</Button>
            </div>
          </div>
        ) : (
          <Button asChild variant="outline" className="min-h-11 self-start"><Link to="/service-profile"><Plus aria-hidden="true" />సర్వీస్ జోడించండి</Link></Button>
        )}
      </div>
    </section>
  );
}
