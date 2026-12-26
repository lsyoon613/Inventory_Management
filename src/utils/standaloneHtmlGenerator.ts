import { koreaDate } from '../../shared/koreaDate';
/**
 * Standalone Single-File HTML downloader
 * Fetches the self-contained HTML asset located in /social_welfare_asset_manager.html
 * and triggers immediate offline download for the user.
 */

export async function downloadStandaloneHtml(): Promise<void> {
  try {
    const response = await fetch('/social_welfare_asset_manager.html');
    if (!response.ok) {
      throw new Error(`Failed to load standalone file: ${response.statusText}`);
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `사회복지관_비품재물조사_단일실행본_${koreaDate()}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  } catch (error) {
    console.error('Error downloading standalone html:', error);
    // Fallback: direct window navigate or prompt
    window.open('/social_welfare_asset_manager.html', '_blank');
  }
}
