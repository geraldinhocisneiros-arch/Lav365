-- LAV365 · permite ao admin apagar fotos de visitas (antes só havia leitura e envio)
create policy fotos_visitas_apagar on storage.objects for delete to authenticated
  using (bucket_id = 'visitas' and (select private.papel_atual()) = 'admin');
