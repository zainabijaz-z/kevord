import {getSupabaseClient, isSupabaseConfigured} from '../lib/supabase';

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
}

export async function uploadMediaFile(
  file: File,
  folder: 'avatars' | 'banners' | 'posts' | 'communities' | 'courses' | 'cvs' | 'opportunities'
): Promise<string> {
  const supabase = getSupabaseClient();
  if (supabase && isSupabaseConfigured) {
    const {
      data: {user},
    } = await supabase.auth.getUser();

    if (user) {
      const ext = file.name.split('.').pop()?.replace(/[^a-zA-Z0-9]/g, '') || 'bin';
      const path = `${user.id}/${folder}/${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)}.${ext}`;

      const {error} = await supabase.storage
        .from('axion-media')
        .upload(path, file, {
          cacheControl: '31536000',
          upsert: false,
        });

      if (!error) {
        const {data} = supabase.storage.from('axion-media').getPublicUrl(path);
        if (data?.publicUrl) {
          return data.publicUrl;
        }
      }
    }
  }

  return readFileAsDataUrl(file);
}
