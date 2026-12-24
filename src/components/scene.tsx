import { useEffect, useEffectEvent, useRef } from "react";
import type { createStory } from "@/scene/story";

export type Story = ReturnType<typeof createStory>;
/** The 3D warehouse. A drawing stands in until it loads, or if it can't. */
export function Scene({
  ready,
  still = !ready,
}: {
  ready?: (story: Story) => void;
  still?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const announce = useEffectEvent((story: Story) => ready?.(story));
  useEffect(() => {
    const element = host.current;
    let story: Story | undefined,
      gone = false;
    import("@/scene/story")
      .then((scene) => {
        if (gone || !element) return;
        story = scene.createStory(element, still);
        element.dataset.ready = "";
        announce(story);
      })
      .catch(() => {
        // No WebGL or a failed download: the drawing stays.
      });
    return () => {
      gone = true;
      story?.dispose();
      if (element) delete element.dataset.ready;
    };
  }, [still]);
  return <div className="scene absolute inset-0" ref={host} />;
}
