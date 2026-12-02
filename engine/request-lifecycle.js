export function handleReleasedFrames(controller,onChange=()=>{}) {
  // The pinned controller has no dispose API and throws for late worker requests.
  // Keep its original handler, but settle requests for a removed frame harmlessly.
  const request = controller.methods.request;
  const counters={active:0,completed:0};
  controller.methods.request = async data => {
    const path = new URL(data.rawUrl).pathname;
    if (!controller.frames.some(frame => path.startsWith(frame.prefix))) {
      return [{ body: null, status: 204, statusText: 'No Content', headers: [] }, []];
    }
    counters.active++;onChange({...counters});
    try{return await request(data);}finally{counters.active--;counters.completed++;onChange({...counters});}
  };
  return counters;
}
