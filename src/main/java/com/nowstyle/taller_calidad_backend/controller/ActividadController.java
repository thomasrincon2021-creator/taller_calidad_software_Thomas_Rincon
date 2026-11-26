package com.nowstyle.taller_calidad_backend.controller;
import com.nowstyle.taller_calidad_backend.model.RegistroActividad;
import com.nowstyle.taller_calidad_backend.repository.RegistroActividadRepository;
import org.springframework.web.bind.annotation.*;
import java.util.List;
@RestController @RequestMapping("/api/actividad")
public class ActividadController {
    private final RegistroActividadRepository repo;
    public ActividadController(RegistroActividadRepository repo){this.repo=repo;}
    @GetMapping public List<RegistroActividad> listar(){return repo.findAll(org.springframework.data.domain.Sort.by(org.springframework.data.domain.Sort.Direction.DESC,"fecha"));}
}
