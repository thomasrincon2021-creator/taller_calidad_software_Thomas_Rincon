package com.nowstyle.taller_calidad_backend.model;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "registro_actividad")
public class RegistroActividad {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    private String actorEmail;
    private String actorUsuario;
    private String actorRol;
    private String accion;
    private String entidad;
    private Long entidadId;
    @Column(length = 500) private String detalle;
    private LocalDateTime fecha = LocalDateTime.now();
    public Long getId(){return id;} public String getActorEmail(){return actorEmail;} public void setActorEmail(String v){actorEmail=v;}
    public String getActorUsuario(){return actorUsuario;} public void setActorUsuario(String v){actorUsuario=v;}
    public String getActorRol(){return actorRol;} public void setActorRol(String v){actorRol=v;} public String getAccion(){return accion;} public void setAccion(String v){accion=v;}
    public String getEntidad(){return entidad;} public void setEntidad(String v){entidad=v;} public Long getEntidadId(){return entidadId;} public void setEntidadId(Long v){entidadId=v;}
    public String getDetalle(){return detalle;} public void setDetalle(String v){detalle=v;} public LocalDateTime getFecha(){return fecha;}
}
