import { buildSceneBackdropHtml } from './themeScenes';
import type { ThemeSceneType } from './themes';

interface ThemeSceneLayerProps {
  scene: ThemeSceneType;
  animations: boolean;
  customWallpaper?: string | null;
  className?: string;
}

export function ThemeSceneLayer({
  scene,
  animations,
  customWallpaper,
  className = '',
}: ThemeSceneLayerProps) {
  const html = buildSceneBackdropHtml(scene, animations, customWallpaper);
  if (!html) return null;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 z-0 overflow-hidden ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
