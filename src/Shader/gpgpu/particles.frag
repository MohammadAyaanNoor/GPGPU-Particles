uniform float uTime;
uniform float uDeltaTime;
uniform sampler2D uBase;
uniform float uFlowFieldInfluence;
uniform float uFlowFieldStrength;
uniform float uFlowFieldFrequency;
uniform float uFlowFieldChunkSize;
uniform vec2 uMouse;


#include ../includes/simplexNoise4d.vert

void main(){
    float time = uTime * 0.2;
    vec2 uv = gl_FragCoord.xy/resolution.xy;
    vec4 particle = texture(uParticles,uv);
    //mouse relative to texture plane FBO
    vec2 mouseScreen = uMouse/resolution.xy;
    //dist between particle and mouse
    float dist = distance(uv,mouseScreen);
    float radius = 5.0;
    float cursorInfluence = smoothstep(radius,0.0,dist);
    //strength boosted near cursor
    float localStrength = uFlowFieldStrength * cursorInfluence * 3.0;

    //base texture unchanged
    vec4 base = texture(uBase,uv);
    //particle dead?
    if(particle.a >= 1.0){
        particle.a = mod(particle.a,1.0);
        particle.xyz = base.xyz;
    }
    else{
    //strength
    float influence = (uFlowFieldInfluence - 0.5) * (-2.0);
    float strength = simplexNoise4d(vec4(base.xyz * uFlowFieldChunkSize,time +1.0));
    strength = smoothstep(influence,1.0,strength);
    //flow field
    vec3 flowField = vec3(
        simplexNoise4d(vec4(particle.xyz * uFlowFieldFrequency + 0.0,time)),
        simplexNoise4d(vec4(particle.xyz * uFlowFieldFrequency + 1.0,time)),
        simplexNoise4d(vec4(particle.xyz * uFlowFieldFrequency + 2.0,time))
    );
    flowField = normalize(flowField);
    //adding flowfield to particle position
    particle.xyz += flowField * uDeltaTime * strength;

    //decay
    particle.a += uDeltaTime * 0.3;
    }
    


    gl_FragColor = particle;
}