export function createRoguelikeBridge(world, engine) {
  return {
    engine,
    world,
    updateRacers(racers, dt) {
      for (const racer of racers) {
        engine.tick(racer, dt);
        if (!racer.events.length) continue;
        const events = racer.events;
        racer.events = [];
        for (const event of events) engine.emit(racer, event.hook, event, world);
      }
    },
  };
}
