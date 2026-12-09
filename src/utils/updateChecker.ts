export const CURRENT_APP_VERSION = '1.2.0';
const GITHUB_REPO = 'anchitduttaauthor-pixel/coders-studio';

export interface UpdateInfo {
  hasUpdate: boolean;
  latestVersion: string;
  releaseNotes: string;
  downloadUrl: string;
}

function isNewerVersion(latest: string, current: string): boolean {
  const l = latest.replace(/^v/, '').split('.').map(Number);
  const c = current.replace(/^v/, '').split('.').map(Number);
  for (let i = 0; i < Math.max(l.length, c.length); i++) {
    const lv = l[i] || 0;
    const cv = c[i] || 0;
    if (lv > cv) return true;
    if (lv < cv) return false;
  }
  return false;
}

export async function checkForAppUpdate(): Promise<UpdateInfo | null> {
  try {
    const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (!res.ok) return null;

    const data = await res.json();
    const latestTag: string = data.tag_name || '';
    const latestClean = latestTag.replace(/^v/, '');

    if (!isNewerVersion(latestClean, CURRENT_APP_VERSION)) {
      return { hasUpdate: false, latestVersion: latestClean, releaseNotes: '', downloadUrl: '' };
    }

    const isAndroid = /Android/i.test(navigator.userAgent);
    const assets: any[] = data.assets || [];
    const matchingAsset = assets.find((a) =>
      isAndroid ? a.name.endsWith('.apk') : a.name.endsWith('.exe')
    );

    return {
      hasUpdate: true,
      latestVersion: latestClean,
      releaseNotes: data.body || 'Bug fixes and improvements.',
      downloadUrl: matchingAsset?.browser_download_url || data.html_url,
    };
  } catch {
    return null;
  }
}