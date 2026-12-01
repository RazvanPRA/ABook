import Share from 'react-native-share';
import type { FileSharer } from './types';

type ShareApi = Pick<typeof Share, 'open'>;

/**
 * `FileSharer` over `react-native-share`. On Android its own FileProvider serves the app's cache
 * (`share_download_paths`: `cache-path /`), where backups are written. Closing the sheet is not
 * an error.
 */
export function createNativeFileSharer(share: ShareApi = Share): FileSharer {
  return {
    async share({ path, mimeType, title }) {
      await share.open({
        url: `file://${path}`,
        type: mimeType,
        filename: path.slice(path.lastIndexOf('/') + 1),
        title,
        failOnCancel: false,
      });
    },
  };
}
