# Story index correlation

Attach the opaque story creation ID to metadata already written in the
processor batch. Follow only the create trigger to avoid reusing that
ID for later index rebuilds. Measure the trigger attempt separately from
confirmed work inside the renderer.
